// The perk screens of the modder's own in the game (docs/design/perk-trees.md, PT4): one redscript file for the mod, with
// the screens, their perks and circuits, the buying and what a save keeps, and a TweakXL file with what the levels do. The
// pictures, the colours and the sounds are the game's own, asked for by name. No imports of Node.

import type { LaidCircuit } from "./circuits";
import { effectRecord, levelText, type LevelChange } from "./perkEdit";
import { cellsOf, perksButton, ResetAt, ScreenSize, screenStyle, TextColor, TitleAt, Wiring, type PerkScreenDesign, type ScreenPerk } from "./perkScreens";
import type { CellPiece, PerkData, PerkStyle, Rgba } from "./perkTypes";

export interface NamedScreen {
  /** Its file's name, and what the mod's code calls it. */
  id: string;
  design: PerkScreenDesign;
}
export interface ScreenFiles {
  script: string;
  /** None: no level does anything by itself. */
  tweak?: string;
}

const Froms = { own: 0, perk: 1, relic: 2 };
const Style = "base\\gameplay\\gui\\fullscreen\\perks\\new_perks_style.inkstyle";

// --- redscript, written out ---
const text = (s: string): string => `"${s.replace(/\r\n?/g, "\n").replace(/[\\"]/g, "\\$&").replace(/\n/g, "\\n").replace(/\p{Cc}/gu, " ")}"`;
const name = (s: string | undefined): string => `n${text(s || "None")}`;
const res = (path: string): string => `r${text(path)}`;
const id = (record: string | undefined): string => `t${text(record ?? "")}`;
const num = (v: number): string => {
  const s = (Math.round(v * 1000) / 1000 || 0).toFixed(3).replace(/0+$/, "");
  return s.endsWith(".") ? `${s}0` : s;
};
const hdr = (c: Rgba): string => `HDRColor(${c.map(num).join(", ")})`;
const hex = (c: string): Rgba => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255).concat(1) as Rgba;
const split = (part: string): [string, string] => [part.slice(0, part.indexOf("|")), part.slice(part.indexOf("|") + 1)];

/** The module of a mod's screens, as the mod's own code imports it. */
export const screenModule = (own: string): string => `EdgePerkScreens.${/^\d/.test(own) ? `m_${own}` : own}`;
/** The quest fact that holds how often a perk is bought. */
export const perkFact = (own: string, screen: string, perk: string): string => `${own}_${screen}_${perk}`.toLowerCase();

const does = (data: PerkData, l: LevelChange): boolean => (l.of ? !!data.levels[l.of]?.effect : !!l.stats?.length);

/** One cell of the game, piece by piece, as the script puts it together. */
function cell(pieces: readonly CellPiece[]): string[] {
  const out: string[] = [];
  for (const d of pieces) {
    if (d.hidden === "around" || (d.hidden && d.role !== "lock") || d.role === "points") continue;
    const [a, b, p, q, x, y] = d.m, at = (u: number, v: number) => [num(a * u + p * v + x), num(b * u + q * v + y)];
    if (d.kind === "text" && d.text) {
      if (d.role === "level") out.push(`      this.Count(cell, ${at(d.w * d.text.ax, d.h / 2).join(", ")}, ${Math.round(d.text.size)}, ${name(d.text.weight ?? "Medium")}, ${name(d.bind?.tintColor)});`);
      continue;
    }
    if (d.kind !== "image" || !d.atlas || !d.part) continue;
    const size = [num(d.w * Math.abs(a)), num(d.h * Math.abs(q))], looks = `${name(d.bind?.tintColor)}, ${name(d.bind?.opacity)}, ${num(d.opacity * d.around)}`;
    if (d.role === "icon") out.push(`      if NotEquals(perk.part, n"None") {`, `        this.Piece(cell, perk.atlas, perk.part, ${[...at(d.w / 2, d.h / 2), ...size].join(", ")}, ${looks});`, "      };");
    else {
      const make = `this.Piece(cell, ${res(d.atlas)}, ${name(d.part)}, ${[...at(d.w / 2, d.h / 2), ...size].join(", ")}, ${looks})`;
      out.push(d.role === "lock" ? `      this.m_locks[ArraySize(this.m_locks) - 1] = ${make};` : `      ${make}${d.nineSlice ? ".SetNineSliceScale(true)" : ""};`);
    }
  }
  return out;
}

/** The colours of a screen that are not the game's: every state of each property that has one. */
function paints(game: PerkStyle, own: PerkStyle): string[] {
  const out: string[] = [];
  for (const [property, states] of Object.entries(own)) {
    if (!Object.entries(states).some(([s, v]) => Array.isArray(v) && JSON.stringify(v) !== JSON.stringify(game[property]?.[s]))) continue;
    for (const [s, v] of Object.entries(states)) if (Array.isArray(v)) out.push(`    s.Paint(${name(property)}, ${name(s)}, ${hdr(v)});`);
  }
  return out;
}

function circuit(c: LaidCircuit): string {
  const [atlas, part] = split(c.part), turned = c.flip || c.turn ? `.Turned(${c.turn ?? 0}, ${!!c.flip})` : "";
  const g = c.grid && c.grid.left + c.grid.top + c.grid.right + c.grid.bottom > 0 ? `.Longer(${[c.grid.left, c.grid.top, c.grid.right, c.grid.bottom].map(num).join(", ")})` : "";
  return `${res(atlas)}, ${name(part)}, ${[c.x, c.y, c.w, c.h].map(num).join(", ")})${turned}${g}`;
}

/** What the mod needs in the game for its screens; undefined without one. `own`: the mod's name in file and record names. */
export function screenFiles(data: PerkData, screens: readonly NamedScreen[], own: string): ScreenFiles | undefined {
  if (!screens.length) return undefined;
  const { art } = data, wiring = new Wiring(art.circuits), kinds = cellsOf(art), cells = [...art.attribute.cells, ...art.relic.cells], used = new Map<string, number>(), records: string[] = [], fills: string[] = [], buttons: string[] = [], opens: string[] = [];
  const kindOf = (p: ScreenPerk): number => {
    if (!used.has(p.cell)) used.set(p.cell, used.size);
    return used.get(p.cell)!;
  };
  for (const { id: screen, design: d } of screens) {
    const lines: string[] = [], relic = new Set(d.perks.filter((p) => /^relic/.test(p.cell)).map((p) => p.id));
    for (const c of d.loose) {
      const laid = wiring.loose(c);
      if (laid) lines.push(`    s.Decor(${name(c.lit)}, ${circuit(laid)};`);
    }
    for (const w of wiring.all(d)) if (w.laid) lines.push(`    s.Wire(${name(w.from)}, ${name(w.to)}, ${relic.has(w.from) && relic.has(w.to)}, ${circuit(w.laid)};`);
    for (const p of d.perks) {
      const icon = p.icon ? data.icons[p.icon] : undefined;
      lines.push(`    s.Perk(${name(p.id)}, ${name(`${screen}.${p.id}`)}, ${name(perkFact(own, screen, p.id))}, ${kindOf(p)}, ${num(p.x)}, ${num(p.y)}, ${p.cost}, ${text(p.name)})`);
      if (icon) lines.push(`      .Icon(${split(icon).map((v, i) => (i ? name(v) : res(v))).join(", ")})`);
      p.levels.forEach((l, i) => {
        const does_ = does(data, l), effect = `${own}.${screen}_${p.id}_Level${i + 1}_Effect`, game = l.of && l.text === undefined ? data.levels[l.of] : undefined;
        if (does_) records.push(...effectRecord(data, l, effect));
        lines.push(`      .Level(${text(levelText(data, l))}, ${id(does_ ? effect : undefined)}${game?.key ? `, ${text(game.key)}, ${id(game.ui)}` : ""})`);
      });
      for (const n of p.needs) lines.push(`      .Needs(${name(n.id)})`);
      lines[lines.length - 1] += ";";
    }
    for (const t of d.texts) if (t.text.trim()) lines.push(`    s.Text(${text(t.text)}, ${num(t.x)}, ${num(t.y)}, ${t.size}, ${hdr(hex(t.color))});`);
    fills.push(`  private final static func Fill_${screen}(s: ref<PerkScreenInfo>) -> Void {
    s.title = ${text(d.title)};
    s.from = ${Froms[d.points.from]};
    s.start = ${d.points.start};
    s.each = ${d.points.each};
    s.ground = ${hdr(hex(d.background))};
${[...paints(art.style, screenStyle(art.style, d.colors)), ...lines].join("\n")}
  }`);
    if (perksButton(d)) {
      buttons.push(`  EdgePerks_${own}_Button(this, ${name(screen)}, n"OnEdgePerks_${own}_${screen}");`);
      opens.push(`@addMethod(NewPerksCategoriesGameController)
protected cb func OnEdgePerks_${own}_${screen}(widget: wref<inkWidget>) -> Bool {
  Perks.Open(${name(screen)});
}`);
    }
  }
  const kindLines = [...used].map(([kind, n]) => `    if perk.cell == ${n} {\n      w = ${num(kinds[kind as keyof typeof kinds].w)};\n      h = ${num(kinds[kind as keyof typeof kinds].h)};\n    };`);
  const pieceLines = [...used].map(([kind, n]) => `    if perk.cell == ${n} {\n${cell(cells[kinds[kind as keyof typeof kinds].at]).join("\n")}\n    };`);
  const small = [...used].filter(([k]) => k !== "medium" && k !== "large"), is = (list: [string, number][]) => list.map(([, n]) => `perk.cell == ${n}`).join(" || ") || "false";
  const fill: Record<string, string> = {
    MODULE: screenModule(own),
    OWN: own,
    SIZES: kindLines.join("\n"),
    PIECES: pieceLines.join("\n"),
    STYLE: res(Style),
    TEXTCOLOR: hdr(hex(TextColor)),
    TITLE: `${num(TitleAt.x)}, ${num(TitleAt.y)}, ${TitleAt.size}`,
    TITLESIZE: String(TitleAt.size),
    POINTSAT: `${num(ScreenSize.w - TitleAt.x)}, ${num(TitleAt.y)}`,
    RESETSIZE: `${num(ResetAt.w)}, ${num(ResetAt.h)}`,
    RESETAT: `${num(ResetAt.x + ResetAt.w / 2)}, ${num(ResetAt.y + ResetAt.h / 2)}`,
    RESETMIDDLE: `${num(ResetAt.w / 2)}, ${num(ResetAt.h / 2)}`,
    SMALL: is(small),
    SOUNDS: [
      [small.filter(([k]) => /^relic/.test(k)), "ui_menu_perk_buy_relic"] as const,
      [small.filter(([k]) => k === "small"), "ui_menu_perk_buy_minor"] as const,
      [[...used].filter(([k]) => k === "large"), "ui_menu_perk_buy_master"] as const,
    ]
      .filter(([list]) => list.length)
      .map(([list, sound]) => `    if ${is(list)} {\n      return n"${sound}";\n    };`)
      .join("\n"),
  };
  const runtime = Runtime.replace(/\/\/([A-Z]+)\/\//g, (_, k: string) => fill[k]);
  const script = `// Made by REDcode's Perk Trees. Apply writes it again, so keep your own code in another file.
// Needs redscript and Codeware${records.length ? ", and TweakXL for what the perks do" : ""}.
//
// From your own script, with: import ${screenModule(own)}.*
//   Perks.Open(n"${screens[0].id}"): opens a screen, from a menu or while playing
//   Perks.Level(n"${screens[0].id}", n"${screens[0].design.perks[0]?.id ?? "perk_1"}"): how often V has bought a perk
//   Perks.Points(n"${screens[0].id}"): how many points are left
//   Perks.GivePoints(n"${screens[0].id}", 1): more points
//   Perks.Reset(n"${screens[0].id}"): gives all points back
// PerkChanged, a Codeware callback event ("${screenModule(own)}.PerkChanged"), says when a perk is bought or given back.
// Quests and other tools can read the quest facts, such as "${perkFact(own, screens[0].id, screens[0].design.perks[0]?.id ?? "perk_1")}".

module ${screenModule(own)}

import Codeware.UI.*

// --- the screens -------------------------------------------------------------------------------

public abstract class PerkScreens {
  public final static func All() -> array<ref<PerkScreenInfo>> {
    let all: array<ref<PerkScreenInfo>>;
${screens.map((s) => `    ArrayPush(all, PerkScreenInfo.Make(${name(s.id)}));\n    PerkScreens.Fill_${s.id}(all[ArraySize(all) - 1]);`).join("\n")}
    return all;
  }

${fills.join("\n\n")}
}
${runtime}${buttons.length ? button(own, buttons, opens) : ""}`;
  return { script, ...(records.length ? { tweak: records.join("\n").trimEnd() + "\n" } : {}) };
}

/** The buttons on the Character screen, above the game's own and above those of other mods made here. */
const button = (own: string, buttons: readonly string[], opens: readonly string[]): string => `
// --- the buttons on the Character screen -------------------------------------------------------

@addField(NewPerksCategoriesGameController)
private let m_edgePerks_${own}: array<ref<HubLinkButton>>;

@wrapMethod(NewPerksCategoriesGameController)
protected cb func OnInitialize() -> Bool {
  let result: Bool = wrappedMethod();
${buttons.join("\n").replaceAll(`EdgePerks_${own}_Button(this, `, `this.EdgePerks_${own}_Button(`)}
  return result;
}

@addMethod(NewPerksCategoriesGameController)
private final func EdgePerks_${own}_Button(screen: CName, call: CName) -> Void {
  let parent: ref<inkCompoundWidget> = inkWidgetRef.Get(this.m_skillsScreenButton).GetParentWidget() as inkCompoundWidget;
  let info: ref<PerkScreenInfo> = PerkKeeper.Get().Screen(screen);
  let button: ref<HubLinkButton>;
  let others: Int32 = 0;
  let i: Int32 = 0;
  if !IsDefined(parent) || !IsDefined(info) {
    return;
  };
  while i < parent.GetNumChildren() {
    if StrBeginsWith(NameToString(parent.GetWidgetByIndex(i).GetName()), "edgePerkScreen") {
      others += 1;
    };
    i += 1;
  };
  button = HubLinkButton.Create();
  button.SetName(StringToName("edgePerkScreen_" + NameToString(screen)));
  button.SetText(PerkKeeper.Say(info.title));
  button.Reparent(parent, this);
  button.GetRootWidget().SetAnchor(inkEAnchor.TopLeft);
  button.SetPosition(3390.0 - 560.0 * Cast<Float>(others / 7), 1690.0 - 140.0 * Cast<Float>(others % 7));
  button.RegisterToCallback(n"OnBtnClick", this, call);
  ArrayPush(this.m_edgePerks_${own}, button);
}

${opens.join("\n\n")}
`;

const Runtime = String.raw`
// --- what a screen is --------------------------------------------------------------------------

public class PerkInfo {
  public let id: CName;
  // Its name in the save, and the quest fact with its level.
  public let key: CName;
  public let fact: CName;
  public let cell: Int32;
  public let x: Float;
  public let y: Float;
  public let cost: Int32;
  public let title: String;
  public let atlas: ResRef;
  public let part: CName;
  public let needs: array<CName>;
  public let texts: array<String>;
  public let effects: array<TweakDBID>;
  // The game's own text and its numbers, for a level taken from the game: so it is in the player's language.
  public let keys: array<String>;
  public let numbers: array<TweakDBID>;

  public final func Icon(atlas: ResRef, part: CName) -> ref<PerkInfo> {
    this.atlas = atlas;
    this.part = part;
    return this;
  }

  public final func Level(text: String, effect: TweakDBID, opt key: String, opt numbers: TweakDBID) -> ref<PerkInfo> {
    ArrayPush(this.texts, text);
    ArrayPush(this.effects, effect);
    ArrayPush(this.keys, key);
    ArrayPush(this.numbers, numbers);
    return this;
  }

  public final func Needs(perk: CName) -> ref<PerkInfo> {
    ArrayPush(this.needs, perk);
    return this;
  }
}

public class PerkCircuit {
  public let from: CName;
  public let to: CName;
  // A circuit of no perk always looks the same.
  public let look: CName;
  public let property: CName;
  public let atlas: ResRef;
  public let part: CName;
  public let x: Float;
  public let y: Float;
  public let w: Float;
  public let h: Float;
  public let quarters: Int32;
  public let mirrored: Bool;
  public let long: Bool;
  public let grid: inkMargin;

  public final func Turned(quarters: Int32, mirrored: Bool) -> ref<PerkCircuit> {
    this.quarters = quarters;
    this.mirrored = mirrored;
    return this;
  }

  // The borders that keep their size when the circuit is longer than its picture.
  public final func Longer(left: Float, top: Float, right: Float, bottom: Float) -> ref<PerkCircuit> {
    this.long = true;
    this.grid = inkMargin(left, top, right, bottom);
    return this;
  }
}

public class PerkScreenText {
  public let text: String;
  public let x: Float;
  public let y: Float;
  public let size: Int32;
  public let color: HDRColor;
}

public class PerkScreenInfo {
  public let id: CName;
  public let title: String;
  // Whose points: 0 its own, 1 the game's perk points, 2 the game's Relic points.
  public let from: Int32;
  public let start: Int32;
  public let each: Int32;
  public let ground: HDRColor;
  public let perks: array<ref<PerkInfo>>;
  public let circuits: array<ref<PerkCircuit>>;
  public let texts: array<ref<PerkScreenText>>;
  private let m_properties: array<CName>;
  private let m_states: array<CName>;
  private let m_colors: array<HDRColor>;

  public final static func Make(id: CName) -> ref<PerkScreenInfo> {
    let s: ref<PerkScreenInfo> = new PerkScreenInfo();
    s.id = id;
    return s;
  }

  public final func Perk(id: CName, key: CName, fact: CName, cell: Int32, x: Float, y: Float, cost: Int32, title: String) -> ref<PerkInfo> {
    let p: ref<PerkInfo> = new PerkInfo();
    p.id = id;
    p.key = key;
    p.fact = fact;
    p.cell = cell;
    p.x = x;
    p.y = y;
    p.cost = cost;
    p.title = title;
    ArrayPush(this.perks, p);
    return p;
  }

  private final func Circuit(atlas: ResRef, part: CName, x: Float, y: Float, w: Float, h: Float) -> ref<PerkCircuit> {
    let c: ref<PerkCircuit> = new PerkCircuit();
    c.atlas = atlas;
    c.part = part;
    c.x = x;
    c.y = y;
    c.w = w;
    c.h = h;
    c.property = n"PerkWire.wireColor";
    ArrayPush(this.circuits, c);
    return c;
  }

  public final func Wire(from: CName, to: CName, relic: Bool, atlas: ResRef, part: CName, x: Float, y: Float, w: Float, h: Float) -> ref<PerkCircuit> {
    let c: ref<PerkCircuit> = this.Circuit(atlas, part, x, y, w, h);
    c.from = from;
    c.to = to;
    if relic {
      c.property = n"PerkWireEspionage.wireColor";
    };
    return c;
  }

  public final func Decor(look: CName, atlas: ResRef, part: CName, x: Float, y: Float, w: Float, h: Float) -> ref<PerkCircuit> {
    let c: ref<PerkCircuit> = this.Circuit(atlas, part, x, y, w, h);
    c.look = look;
    return c;
  }

  public final func Text(text: String, x: Float, y: Float, size: Int32, color: HDRColor) -> Void {
    let t: ref<PerkScreenText> = new PerkScreenText();
    t.text = text;
    t.x = x;
    t.y = y;
    t.size = size;
    t.color = color;
    ArrayPush(this.texts, t);
  }

  // A colour of the screen's own, for one property of the game's perk style in one state.
  public final func Paint(property: CName, state: CName, color: HDRColor) -> Void {
    ArrayPush(this.m_properties, property);
    ArrayPush(this.m_states, state);
    ArrayPush(this.m_colors, color);
  }

  public final func HasPaint(property: CName) -> Bool {
    return ArrayContains(this.m_properties, property);
  }

  public final func PaintOf(property: CName, state: CName) -> HDRColor {
    let color: HDRColor = HDRColor(1.0, 1.0, 1.0, 1.0);
    let i: Int32 = 0;
    while i < ArraySize(this.m_properties) {
      if Equals(this.m_properties[i], property) {
        if Equals(this.m_states[i], state) {
          return this.m_colors[i];
        };
        if Equals(this.m_states[i], n"Default") {
          color = this.m_colors[i];
        };
      };
      i += 1;
    };
    return color;
  }

  public final func Find(perk: CName) -> ref<PerkInfo> {
    let i: Int32 = 0;
    while i < ArraySize(this.perks) {
      if Equals(this.perks[i].id, perk) {
        return this.perks[i];
      };
      i += 1;
    };
    return null;
  }
}

// --- for the mod's own code --------------------------------------------------------------------

public class PerkChanged extends CallbackSystemEvent {
  public let screen: CName;
  public let perk: CName;
  public let level: Int32;
}

public abstract class Perks {
  public final static func Open(screen: CName) -> Bool {
    return PerkKeeper.Get().Open(screen);
  }

  public final static func Level(screen: CName, perk: CName) -> Int32 {
    let s: ref<PerkScreenInfo> = PerkKeeper.Get().Screen(screen);
    let p: ref<PerkInfo> = IsDefined(s) ? s.Find(perk) : null;
    return IsDefined(p) ? PerkKeeper.Get().Level(p) : 0;
  }

  public final static func Points(screen: CName) -> Int32 {
    let s: ref<PerkScreenInfo> = PerkKeeper.Get().Screen(screen);
    return IsDefined(s) ? PerkKeeper.Get().Points(s) : 0;
  }

  public final static func GivePoints(screen: CName, points: Int32) -> Void {
    let s: ref<PerkScreenInfo> = PerkKeeper.Get().Screen(screen);
    if IsDefined(s) {
      PerkKeeper.Get().Give(s, points);
    };
  }

  public final static func Reset(screen: CName) -> Void {
    let s: ref<PerkScreenInfo> = PerkKeeper.Get().Screen(screen);
    if IsDefined(s) {
      PerkKeeper.Get().Reset(s);
    };
  }
}

// --- what V has bought, kept in the save ---------------------------------------------------------

public class PerkKeeper extends ScriptableSystem {
  // One entry for each perk V has: its name, its level, the points it cost and whose points those were.
  private persistent let m_keys: array<CName>;
  private persistent let m_levels: array<Int32>;
  private persistent let m_paid: array<Int32>;
  private persistent let m_from: array<Int32>;
  // Points the mod's code gave, for each screen.
  private persistent let m_screens: array<CName>;
  private persistent let m_given: array<Int32>;
  private let m_all: array<ref<PerkScreenInfo>>;
  private let m_popup: wref<PerkScreenPopup>;

  public final static func Get() -> ref<PerkKeeper> {
    return GameInstance.GetScriptableSystemsContainer(GetGameInstance()).Get(n"//MODULE//.PerkKeeper") as PerkKeeper;
  }

  // A text of the modder's, or one of the game's by its LocKey.
  public final static func Say(text: String) -> String {
    return StrBeginsWith(text, "LocKey#") ? GetLocalizedText(text) : text;
  }

  private final func V() -> ref<PlayerPuppet> {
    let player: ref<PlayerPuppet> = GetPlayer(this.GetGameInstance());
    return IsDefined(player) && !player.IsReplacer() ? player : null;
  }

  private final func Data() -> ref<PlayerDevelopmentData> {
    let player: ref<PlayerPuppet> = this.V();
    return IsDefined(player) ? PlayerDevelopmentSystem.GetData(player) : null;
  }

  private final func All() -> Void {
    if ArraySize(this.m_all) == 0 {
      this.m_all = PerkScreens.All();
    };
  }

  public final func Screen(id: CName) -> ref<PerkScreenInfo> {
    let i: Int32 = 0;
    this.All();
    while i < ArraySize(this.m_all) {
      if Equals(this.m_all[i].id, id) {
        return this.m_all[i];
      };
      i += 1;
    };
    return null;
  }

  // --- a save that loads ---

  private final func OnPlayerAttach(request: ref<PlayerAttachRequest>) -> Void {
    let player: ref<PlayerPuppet> = request.owner as PlayerPuppet;
    let data: ref<PlayerDevelopmentData>;
    if !IsDefined(player) || player.IsReplacer() || GameInstance.GetSystemRequestsHandler().IsPreGame() {
      return;
    };
    data = PlayerDevelopmentSystem.GetData(player);
    if !IsDefined(data) {
      return;
    };
    this.All();
    this.Tidy(data);
    this.Start(player);
  }

  // The mod may have changed since the save: perks and levels that are gone give their points back.
  private final func Tidy(data: ref<PlayerDevelopmentData>) -> Void {
    let i: Int32 = ArraySize(this.m_keys) - 1;
    while i >= 0 {
      let perk: ref<PerkInfo> = this.Known(this.m_keys[i]);
      let most: Int32 = IsDefined(perk) ? ArraySize(perk.effects) : 0;
      if this.m_levels[i] > most {
        let back: Int32 = most == 0 ? this.m_paid[i] : (this.m_paid[i] / this.m_levels[i]) * (this.m_levels[i] - most);
        PerkKeeper.Pay(data, this.m_from[i], back);
        this.m_paid[i] -= back;
        this.m_levels[i] = most;
      };
      if this.m_levels[i] <= 0 {
        this.Forget(i);
      };
      i -= 1;
    };
  }

  // What the perks do is not in the save: it is switched on again each time V comes into the game.
  private final func Start(player: ref<PlayerPuppet>) -> Void {
    let s: Int32 = 0;
    while s < ArraySize(this.m_all) {
      let perks: array<ref<PerkInfo>> = this.m_all[s].perks;
      let i: Int32 = 0;
      while i < ArraySize(perks) {
        let level: Int32 = this.Level(perks[i]);
        let l: Int32 = 0;
        while l < level {
          this.Switch(player, perks[i].effects[l], false);
          this.Switch(player, perks[i].effects[l], true);
          l += 1;
        };
        this.Fact(perks[i], level);
        i += 1;
      };
      s += 1;
    };
  }

  private final func Switch(player: ref<PlayerPuppet>, effect: TweakDBID, on: Bool) -> Void {
    let packages: ref<GameplayLogicPackageSystem> = GameInstance.GetGameplayLogicPackageSystem(this.GetGameInstance());
    if !TDBID.IsValid(effect) {
      return;
    };
    if on {
      packages.ApplyPackage(player, player, effect);
    } else {
      packages.RemovePackage(player, effect);
    };
  }

  private final func Fact(perk: ref<PerkInfo>, level: Int32) -> Void {
    let quests: ref<QuestsSystem> = GameInstance.GetQuestsSystem(this.GetGameInstance());
    if quests.GetFact(perk.fact) != level {
      quests.SetFact(perk.fact, level);
    };
  }

  // --- entries ---

  private final func Known(key: CName) -> ref<PerkInfo> {
    let s: Int32 = 0;
    while s < ArraySize(this.m_all) {
      let perks: array<ref<PerkInfo>> = this.m_all[s].perks;
      let i: Int32 = 0;
      while i < ArraySize(perks) {
        if Equals(perks[i].key, key) {
          return perks[i];
        };
        i += 1;
      };
      s += 1;
    };
    return null;
  }

  private final func Forget(at: Int32) -> Void {
    ArrayErase(this.m_keys, at);
    ArrayErase(this.m_levels, at);
    ArrayErase(this.m_paid, at);
    ArrayErase(this.m_from, at);
  }

  public final func Level(perk: ref<PerkInfo>) -> Int32 {
    let at: Int32 = ArrayFindFirst(this.m_keys, perk.key);
    return at < 0 ? 0 : Min(this.m_levels[at], ArraySize(perk.effects));
  }

  public final func IsFull(perk: ref<PerkInfo>) -> Bool {
    return this.Level(perk) >= ArraySize(perk.effects);
  }

  // A perk opens when all it needs is bought in full.
  public final func IsOpen(screen: ref<PerkScreenInfo>, perk: ref<PerkInfo>) -> Bool {
    let i: Int32 = 0;
    if this.Level(perk) > 0 {
      return true;
    };
    while i < ArraySize(perk.needs) {
      let need: ref<PerkInfo> = screen.Find(perk.needs[i]);
      if IsDefined(need) && !this.IsFull(need) {
        return false;
      };
      i += 1;
    };
    return true;
  }

  // --- points ---

  // The game's points; a screen's own are counted, not kept.
  private final static func Pay(data: ref<PlayerDevelopmentData>, from: Int32, points: Int32) -> Void {
    if points == 0 || from == 0 {
      return;
    };
    data.AddDevelopmentPoints(points, from == 1 ? gamedataDevelopmentPointType.Primary : gamedataDevelopmentPointType.Espionage);
  }

  public final func Points(screen: ref<PerkScreenInfo>) -> Int32 {
    let data: ref<PlayerDevelopmentData> = this.Data();
    let i: Int32 = 0;
    let left: Int32;
    let at: Int32;
    if !IsDefined(data) {
      return 0;
    };
    if screen.from != 0 {
      return data.GetDevPoints(screen.from == 1 ? gamedataDevelopmentPointType.Primary : gamedataDevelopmentPointType.Espionage);
    };
    left = screen.start + screen.each * Max(0, data.GetProficiencyLevel(gamedataProficiencyType.Level) - 1);
    at = ArrayFindFirst(this.m_screens, screen.id);
    if at >= 0 {
      left += this.m_given[at];
    };
    while i < ArraySize(screen.perks) {
      at = ArrayFindFirst(this.m_keys, screen.perks[i].key);
      if at >= 0 && this.m_from[at] == 0 {
        left -= this.m_paid[at];
      };
      i += 1;
    };
    return Max(0, left);
  }

  public final func Give(screen: ref<PerkScreenInfo>, points: Int32) -> Void {
    let data: ref<PlayerDevelopmentData> = this.Data();
    let at: Int32;
    if !IsDefined(data) {
      return;
    };
    if screen.from != 0 {
      PerkKeeper.Pay(data, screen.from, points);
    } else {
      at = ArrayFindFirst(this.m_screens, screen.id);
      if at < 0 {
        ArrayPush(this.m_screens, screen.id);
        ArrayPush(this.m_given, points);
      } else {
        this.m_given[at] += points;
      };
    };
    this.Show();
  }

  // --- buying and giving back ---

  public final func Buy(screen: ref<PerkScreenInfo>, perk: ref<PerkInfo>) -> Bool {
    let player: ref<PlayerPuppet> = this.V();
    let data: ref<PlayerDevelopmentData> = this.Data();
    let at: Int32;
    if !IsDefined(data) || this.IsFull(perk) || !this.IsOpen(screen, perk) || this.Points(screen) < perk.cost {
      return false;
    };
    at = ArrayFindFirst(this.m_keys, perk.key);
    if at < 0 {
      at = ArraySize(this.m_keys);
      ArrayPush(this.m_keys, perk.key);
      ArrayPush(this.m_levels, 0);
      ArrayPush(this.m_paid, 0);
      ArrayPush(this.m_from, screen.from);
    };
    // Points are given back to where they came from, so a level bought with others starts a new count.
    if this.m_from[at] != screen.from {
      PerkKeeper.Pay(data, this.m_from[at], this.m_paid[at]);
      this.m_paid[at] = 0;
      this.m_from[at] = screen.from;
    };
    PerkKeeper.Pay(data, screen.from, -perk.cost);
    this.m_paid[at] += perk.cost;
    this.m_levels[at] += 1;
    this.Switch(player, perk.effects[this.m_levels[at] - 1], true);
    this.Tell(screen, perk, this.m_levels[at]);
    return true;
  }

  // Not while V has a perk that needs this one.
  public final func MaySell(screen: ref<PerkScreenInfo>, perk: ref<PerkInfo>) -> Bool {
    let i: Int32 = 0;
    if this.Level(perk) == 0 {
      return false;
    };
    while i < ArraySize(screen.perks) {
      if ArrayContains(screen.perks[i].needs, perk.id) && this.Level(screen.perks[i]) > 0 {
        return false;
      };
      i += 1;
    };
    return true;
  }

  public final func Sell(screen: ref<PerkScreenInfo>, perk: ref<PerkInfo>) -> Bool {
    if !this.MaySell(screen, perk) {
      return false;
    };
    return this.TakeLevel(screen, perk);
  }

  private final func TakeLevel(screen: ref<PerkScreenInfo>, perk: ref<PerkInfo>) -> Bool {
    let player: ref<PlayerPuppet> = this.V();
    let data: ref<PlayerDevelopmentData> = this.Data();
    let at: Int32 = ArrayFindFirst(this.m_keys, perk.key);
    let back: Int32;
    let level: Int32;
    if !IsDefined(data) || at < 0 {
      return false;
    };
    level = this.m_levels[at] - 1;
    back = this.m_paid[at] / this.m_levels[at];
    PerkKeeper.Pay(data, this.m_from[at], back);
    this.m_paid[at] -= back;
    this.m_levels[at] = level;
    if level < ArraySize(perk.effects) {
      this.Switch(player, perk.effects[level], false);
    };
    if level <= 0 {
      this.Forget(at);
    };
    this.Tell(screen, perk, level);
    return true;
  }

  public final func Reset(screen: ref<PerkScreenInfo>) -> Void {
    let i: Int32 = 0;
    while i < ArraySize(screen.perks) {
      while this.Level(screen.perks[i]) > 0 && this.TakeLevel(screen, screen.perks[i]) {
      };
      i += 1;
    };
    this.Show();
  }

  private final func Tell(screen: ref<PerkScreenInfo>, perk: ref<PerkInfo>, level: Int32) -> Void {
    let e: ref<PerkChanged> = new PerkChanged();
    this.Fact(perk, level);
    e.screen = screen.id;
    e.perk = perk.id;
    e.level = level;
    GameInstance.GetCallbackSystem().DispatchEvent(e);
  }

  // --- the picture ---

  public final func Open(id: CName) -> Bool {
    let screen: ref<PerkScreenInfo> = this.Screen(id);
    let popup: ref<PerkScreenPopup>;
    let asked: ref<PerkScreenAsked>;
    if !IsDefined(screen) || !IsDefined(this.V()) {
      return false;
    };
    popup = PerkScreenPopup.Make(screen, !GameInstance.GetBlackboardSystem(this.GetGameInstance()).Get(GetAllBlackboardDefs().UI_System).GetBool(GetAllBlackboardDefs().UI_System.IsInMenu));
    if !PerkDoor.Get().Enter(popup) {
      return false;
    };
    this.m_popup = popup;
    asked = new PerkScreenAsked();
    asked.popup = popup;
    GameInstance.GetUISystem(this.GetGameInstance()).QueueEvent(asked);
    return true;
  }

  private final func Show() -> Void {
    if IsDefined(this.m_popup) && this.m_popup.IsInitialized() {
      this.m_popup.Draw();
    };
  }
}

// --- when a screen may open --------------------------------------------------------------------

// Codeware shows a popup only when no other has its place, and a popup that never closed keeps that place until the game
// ends. So none opens behind a loading screen, and one that is open when another save loads is cleared away. Should one
// be asked for and never show all the same, it is taken back, with the pause that came with it.
public class PerkDoor extends ScriptableService {
  private let m_hasBar: Bool;
  private let m_barSince: Float;
  private let m_popup: ref<PerkScreenPopup>;
  private let m_popupSince: Float;
  private let m_popupKeys: Int32;
  // Weak: the game holds V until the last hold on a screen's notification is let go, the request's too. Whoever is to put
  // the screen in its place keeps it until then, and after that only the screen has it.
  private let m_request: wref<CustomPopupAttachRequest>;

  public final static func Get() -> ref<PerkDoor> {
    return GameInstance.GetScriptableServiceContainer().GetService(n"//MODULE//.PerkDoor") as PerkDoor;
  }

  private cb func OnLoad() {
    GameInstance.GetCallbackSystem().RegisterCallback(n"Session/BeforeEnd", this, n"OnSessionEnd");
    GameInstance.GetCallbackSystem().RegisterCallback(n"Input/Key", this, n"OnKey");
  }

  private cb func OnSessionEnd(event: ref<GameSessionEvent>) {
    this.Clear();
  }

  private final func Now() -> Float {
    return EngineTime.ToFloat(GameInstance.GetEngineTime(GetGameInstance()));
  }

  private final func Since(time: Float) -> Float {
    let past: Float = this.Now() - time;
    return past < 0.0 ? 100000.0 : past;
  }

  // The loading bar moves. The bar itself is made once, at the start of the game.
  public final func BarMoves() -> Void {
    this.m_hasBar = true;
    this.m_barSince = this.Now();
  }

  private final func IsLoading() -> Bool {
    let locks: array<gameSaveLock>;
    if GameInstance.GetSystemRequestsHandler().IsPreGame() || (this.m_hasBar && this.Since(this.m_barSince) < 2.0) {
      return true;
    };
    GameInstance.IsSavingLocked(GetGameInstance(), locks);
    for lock in locks {
      if Equals(lock.reason, gameSaveLockReason.LoadingScreen) {
        return true;
      };
    };
    return false;
  }

  public final func Enter(popup: ref<PerkScreenPopup>) -> Bool {
    let manager: ref<CustomPopupManager> = CustomPopupManager.GetInstance();
    if this.IsLoading() || !IsDefined(manager) || !manager.IsInitialized() {
      return false;
    };
    // It is on the screen, or on its way there.
    this.Check(0);
    if IsDefined(this.m_popup) && !this.m_popup.IsGone() {
      return false;
    };
    if ArrayContains(manager.m_notificationQueues, popup.GetQueueName()) {
      return false;
    };
    this.m_popup = popup;
    this.m_popupSince = this.Now();
    this.m_popupKeys = 0;
    this.m_request = null;
    GameInstance.GetDelaySystem(GetGameInstance()).DelayCallback(PerkDoorCheck.Create(popup), 3.0, false);
    return true;
  }

  // As Codeware shows its popups, but with a hold on the request, so that it can be taken back.
  public final func Show(popup: ref<PerkScreenPopup>) -> Void {
    let manager: ref<CustomPopupManager> = CustomPopupManager.GetInstance();
    let data: ref<CustomPopupNotificationData>;
    let request: ref<CustomPopupAttachRequest>;
    if popup != this.m_popup || popup.IsGone() || ArrayContains(manager.m_notificationQueues, popup.GetQueueName()) {
      return;
    };
    data = new CustomPopupNotificationData();
    data.manager = manager;
    data.controller = popup;
    data.notificationName = popup.GetName();
    data.queueName = popup.GetQueueName();
    data.isBlocking = popup.IsBlocking();
    data.useCursor = popup.UseCursor();
    ArrayPush(manager.m_notificationQueues, data.queueName);
    request = CustomPopupAttachRequest.Create(popup, data, manager.m_gameController.ShowGameNotification(data), ArraySize(manager.m_notificationQueues) - 1);
    GameInstance.GetDelaySystem(GetGameInstance()).DelayCallback(PerkDoorPlace.For(manager, request), 0.0);
    this.m_request = request;
  }

  // Delays stand still with the game, keys do not.
  private cb func OnKey(event: ref<KeyInputEvent>) {
    if Equals(event.GetAction(), EInputAction.IACT_Press) {
      this.Check(1);
    };
  }

  // A screen shows within a second. One that has not after three, or after the sixth key, never will.
  public final func Check(keys: Int32) -> Void {
    let request: ref<CustomPopupAttachRequest> = this.m_request;
    let popup: ref<PerkScreenPopup> = this.m_popup;
    if !IsDefined(this.m_popup) || this.m_popup.IsGone() || this.m_popup.IsShown() {
      return;
    };
    this.m_popupKeys += keys;
    if this.Since(this.m_popupSince) < 2.9 && this.m_popupKeys < 6 {
      return;
    };
    this.Clear();
    if IsDefined(request) && IsDefined(request.GetNotificationToken()) {
      request.GetNotificationToken().TriggerCallback(request.GetNotificationData());
    } else {
      popup.LetGo();
    };
  }

  // The screen that stood when the game was left: nothing would ever close it.
  public final func Clear() -> Void {
    let manager: ref<CustomPopupManager> = CustomPopupManager.GetInstance();
    if IsDefined(this.m_popup) && !this.m_popup.IsGone() {
      this.m_popup.Abandon();
      if IsDefined(manager) {
        ArrayRemove(manager.m_notificationQueues, this.m_popup.GetQueueName());
      };
    };
    this.m_popup = null;
    this.m_request = null;
  }

  public final func NewGame(controller: ref<inkGameController>) -> Void {
    if IsDefined(this.m_popup) && !this.m_popup.IsGone() && this.m_popup.GetGameController() != controller {
      this.Clear();
    };
  }
}

public class PerkDoorCheck extends DelayCallback {
  private let m_popup: wref<PerkScreenPopup>;

  public final static func Create(popup: ref<PerkScreenPopup>) -> ref<PerkDoorCheck> {
    let self: ref<PerkDoorCheck> = new PerkDoorCheck();
    self.m_popup = popup;
    return self;
  }

  public func Call() -> Void {
    if IsDefined(this.m_popup) && !this.m_popup.IsGone() {
      PerkDoor.Get().Check(0);
    };
  }
}

@wrapMethod(LoadingScreenProgressBarController)
public final func SetProgress(progress: Float) -> Void {
  PerkDoor.Get().BarMoves();
  wrappedMethod(progress);
}

// Codeware puts a screen in its place as soon as the game has made one. One that was taken back must not get it later.
public class PerkDoorPlace extends CustomPopupAttachCallback {
  public func Call() -> Void {
    let popup: ref<PerkScreenPopup> = this.m_request.GetPopupController() as PerkScreenPopup;
    if popup.IsGone() {
      return;
    };
    if IsDefined(this.m_manager.m_notificationsContainer.GetWidget(this.m_request.GetQueueIndex())) {
      this.m_manager.AttachPopup(this.m_request);
      this.m_request = null;
    } else {
      GameInstance.GetDelaySystem(GetGameInstance()).DelayCallback(this, 0.0);
    };
  }

  public final static func For(manager: ref<CustomPopupManager>, request: ref<CustomPopupAttachRequest>) -> ref<PerkDoorPlace> {
    let self: ref<PerkDoorPlace> = new PerkDoorPlace();
    self.m_manager = manager;
    self.m_request = request;
    return self;
  }
}

public class PerkScreenAsked extends Event {
  public let popup: ref<PerkScreenPopup>;
}

@addMethod(PopupsManager)
protected cb func OnEdgePerkScreenAsked_//OWN//(evt: ref<PerkScreenAsked>) -> Bool {
  PerkDoor.Get().Show(evt.popup);
}

@wrapMethod(PopupsManager)
protected cb func OnPlayerAttach(playerPuppet: ref<GameObject>) -> Bool {
  PerkDoor.Get().NewGame(this);
  return wrappedMethod(playerPuppet);
}

// --- the screen --------------------------------------------------------------------------------

public class PerkScreenPopup extends InMenuPopup {
  private let m_keeper: ref<PerkKeeper>;
  private let m_screen: ref<PerkScreenInfo>;
  private let m_inWorld: Bool;
  private let m_canvas: wref<inkCanvas>;
  private let m_cells: array<wref<inkCompoundWidget>>;
  private let m_locks: array<wref<inkWidget>>;
  private let m_counts: array<wref<inkText>>;
  private let m_wires: array<wref<inkWidget>>;
  private let m_ends: array<ref<PerkCircuit>>;
  private let m_points: wref<inkText>;
  private let m_resetText: wref<inkText>;
  private let m_sure: Bool;
  private let m_tip: wref<inkCompoundWidget>;
  private let m_tipLines: wref<inkCompoundWidget>;
  private let m_over: Int32;
  private let m_tipTick: ref<inkAnimProxy>;
  private let m_tipGuess: Float;
  private let m_hintsAt: wref<inkCompoundWidget>;
  private let m_hints: ref<ButtonHintsEx>;
  private let m_isUp: Bool;
  private let m_isGone: Bool;
  private let m_isShown: Bool;

  public final static func Make(screen: ref<PerkScreenInfo>, inWorld: Bool) -> ref<PerkScreenPopup> {
    let self: ref<PerkScreenPopup> = new PerkScreenPopup();
    self.m_screen = screen;
    self.m_inWorld = inWorld;
    self.m_keeper = PerkKeeper.Get();
    self.m_over = -1;
    return self;
  }

  public func GetQueueName() -> CName {
    return this.m_inWorld ? n"game_popup" : n"menu_popup";
  }

  protected func CreateVignette() {}

  protected func CreateContainer() {
    let root: ref<inkCompoundWidget> = this.GetRootCompoundWidget();
    let canvas: ref<inkCanvas> = new inkCanvas();
    let ground: ref<inkRectangle> = new inkRectangle();
    let i: Int32 = 0;
    root.SetAnchor(inkEAnchor.Centered);
    root.SetAnchorPoint(Vector2(0.5, 0.5));
    canvas.SetName(n"container");
    canvas.SetSize(Vector2(3840.0, 2160.0));
    canvas.SetAnchor(inkEAnchor.Centered);
    canvas.SetAnchorPoint(Vector2(0.5, 0.5));
    canvas.Reparent(root);
    // While playing, the game bends this layer like the HUD and its edges go out of sight.
    if this.m_inWorld {
      canvas.SetScale(Vector2(0.9, 0.9));
    };
    this.m_canvas = canvas;
    this.m_container = canvas;
    this.SetContainerWidget(canvas);
    // Wider than the page, for wide monitors.
    ground.SetName(n"ground");
    ground.SetAnchor(inkEAnchor.Centered);
    ground.SetAnchorPoint(Vector2(0.5, 0.5));
    ground.SetSize(Vector2(9000.0, 5000.0));
    ground.SetTintColor(this.m_screen.ground);
    ground.Reparent(canvas);

    while i < ArraySize(this.m_screen.circuits) {
      this.Circuit(this.m_screen.circuits[i]);
      i += 1;
    };
    i = 0;
    while i < ArraySize(this.m_screen.perks) {
      this.Cell(this.m_screen.perks[i], i);
      i += 1;
    };
    i = 0;
    while i < ArraySize(this.m_screen.texts) {
      let t: ref<PerkScreenText> = this.m_screen.texts[i];
      this.Words(canvas, PerkKeeper.Say(t.text), t.x, t.y, t.size, n"Medium", t.color, 0.5);
      i += 1;
    };
    this.Words(canvas, PerkKeeper.Say(this.m_screen.title), //TITLE//, n"Semi-Bold", //TEXTCOLOR//, 0.0);
    this.Points();
    this.ResetButton();
    this.Hints();
    this.Tip();
    this.Draw();
  }

  protected cb func OnInitialize() {
    super.OnInitialize();
    // The popup would close on the confirm key as well, which buys here.
    this.m_confirmAction = n"edge_perk_screen_none";
    this.m_hints = ButtonHintsManager.GetInstance().SpawnButtonHints(this.m_hintsAt);
    this.m_hints.SetStyle(n"popup");
    this.DrawHints();
  }

  public final func IsGone() -> Bool {
    return this.m_isGone;
  }

  public final func IsShown() -> Bool {
    return this.m_isShown;
  }

  // The game ends while the screen stands, or it never showed.
  public final func Abandon() -> Void {
    this.m_isGone = true;
    this.Leave();
  }

  // In its place, but it never showed.
  public final func LetGo() -> Void {
    if IsDefined(this.m_notificationToken) {
      this.ResetNotificationData();
    };
  }

  // While playing, the game has to be told that a screen is up. In a menu it knows.
  protected cb func OnShow() {
    super.OnShow();
    GameInstance.GetCallbackSystem().RegisterCallback(n"Input/Key", this, n"OnKey");
    this.m_isUp = true;
    if this.m_inWorld {
      let ui: ref<UISystem> = GameInstance.GetUISystem(this.GetGame());
      ui.PushGameContext(UIGameContext.ModalPopup);
      ui.RequestNewVisualState(n"inkModalPopupState");
      TimeDilationHelper.SetTimeDilationWithProfile(this.GetPlayer(), "radialMenu", true, true);
    };
  }

  // The keys are those of the screen's own input context, which is there by now.
  protected cb func OnShown() {
    super.OnShown();
    this.m_isShown = true;
    this.DrawHints();
  }

  protected cb func OnHide() {
    super.OnHide();
    this.WatchTip(false);
    this.Leave();
  }

  protected cb func OnHidden() {
    super.OnHidden();
    this.m_isGone = true;
  }

  private final func Leave() -> Void {
    if !this.m_isUp {
      return;
    };
    this.m_isUp = false;
    GameInstance.GetCallbackSystem().UnregisterCallback(n"Input/Key", this, n"OnKey");
    if this.m_inWorld {
      let ui: ref<UISystem> = GameInstance.GetUISystem(this.GetGame());
      ui.PopGameContext(UIGameContext.ModalPopup);
      ui.RestorePreviousVisualState(n"inkModalPopupState");
      TimeDilationHelper.SetTimeDilationWithProfile(this.GetPlayer(), "radialMenu", false, false);
    };
  }

  // --- its parts ---

  private final func Place(widget: ref<inkWidget>, parent: ref<inkCompoundWidget>, x: Float, y: Float) -> Void {
    widget.SetAnchor(inkEAnchor.TopLeft);
    widget.SetAnchorPoint(Vector2(0.5, 0.5));
    widget.SetMargin(inkMargin(x, y, 0.0, 0.0));
    widget.Reparent(parent);
  }

  private final func Words(parent: ref<inkCompoundWidget>, text: String, x: Float, y: Float, size: Int32, weight: CName, color: HDRColor, hold: Float) -> ref<inkText> {
    let label: ref<inkText> = new inkText();
    label.SetFontFamily("base\\gameplay\\gui\\fonts\\raj\\raj.inkfontfamily");
    label.SetFontStyle(weight);
    label.SetFontSize(size);
    label.SetLetterCase(textLetterCase.UpperCase);
    label.SetFitToContent(true);
    label.SetTintColor(color);
    label.SetText(text);
    this.Place(label, parent, x, y);
    label.SetAnchorPoint(Vector2(hold, 0.5));
    return label;
  }

  // A part of a cell or a circuit. It is named after the property its colour comes from, so Paint finds that again.
  private final func Piece(parent: ref<inkCompoundWidget>, atlas: ResRef, part: CName, x: Float, y: Float, w: Float, h: Float, color: CName, opacity: CName, fade: Float) -> ref<inkImage> {
    let image: ref<inkImage> = new inkImage();
    image.SetName(color);
    image.SetAtlasResource(atlas);
    image.SetTexturePart(part);
    image.SetStyle(//STYLE//);
    if NotEquals(color, n"None") && !this.m_screen.HasPaint(color) {
      image.BindProperty(n"tintColor", color);
    };
    if NotEquals(opacity, n"None") {
      image.BindProperty(n"opacity", opacity);
    } else {
      image.SetOpacity(fade);
    };
    image.SetSize(Vector2(w, h));
    this.Place(image, parent, x, y);
    return image;
  }

  private final func Paint(widget: ref<inkWidget>, state: CName) -> Void {
    widget.SetState(state);
    if this.m_screen.HasPaint(widget.GetName()) {
      widget.SetTintColor(this.m_screen.PaintOf(widget.GetName(), state));
    };
  }

  private final func Circuit(c: ref<PerkCircuit>) -> Void {
    let image: ref<inkImage> = this.Piece(this.m_canvas, c.atlas, c.part, c.x, c.y, c.w, c.h, c.property, n"None", 1.0);
    image.SetRenderTransformPivot(Vector2(0.5, 0.5));
    if c.long {
      image.SetNineSliceScale(true);
      image.SetNineSliceGrid(c.mirrored ? inkMargin(c.grid.right, c.grid.top, c.grid.left, c.grid.bottom) : c.grid);
    };
    // A scale of -1 leaves the picture out.
    if c.mirrored {
      image.SetBrushMirrorType(inkBrushMirrorType.Horizontal);
    };
    if c.quarters > 0 {
      image.SetRotation(90.0 * Cast<Float>(c.quarters));
    };
    if NotEquals(c.look, n"None") {
      this.Paint(image, c.look);
      return;
    };
    ArrayPush(this.m_wires, image);
    ArrayPush(this.m_ends, c);
  }

  private final func Count(cell: ref<inkCompoundWidget>, x: Float, y: Float, size: Int32, weight: CName, color: CName) -> Void {
    let label: ref<inkText> = this.Words(cell, "", x, y, size, weight, HDRColor(1.0, 1.0, 1.0, 1.0), 0.5);
    label.SetName(color);
    label.SetStyle(//STYLE//);
    if NotEquals(color, n"None") && !this.m_screen.HasPaint(color) {
      label.BindProperty(n"tintColor", color);
    };
    this.m_counts[ArraySize(this.m_counts) - 1] = label;
  }

  private final func Cell(perk: ref<PerkInfo>, index: Int32) -> Void {
    let cell: ref<inkCanvas> = new inkCanvas();
    let w: Float;
    let h: Float;
//SIZES//
    cell.SetName(StringToName("perk" + IntToString(index)));
    cell.SetSize(Vector2(w, h));
    cell.SetInteractive(true);
    this.Place(cell, this.m_canvas, perk.x, perk.y);
    ArrayPush(this.m_cells, cell);
    ArrayPush(this.m_locks, null);
    ArrayPush(this.m_counts, null);
//PIECES//
    cell.RegisterToCallback(n"OnRelease", this, n"OnPerkRelease");
    cell.RegisterToCallback(n"OnEnter", this, n"OnPerkEnter");
    cell.RegisterToCallback(n"OnLeave", this, n"OnPerkLeave");
  }

  private final func PointsName() -> String {
    if this.m_screen.from == 1 {
      return GetLocalizedText("LocKey#15442");
    };
    return this.m_screen.from == 2 ? GetLocalizedText("LocKey#93120") : "Points";
  }

  // The word and the number in a row, held at its right end.
  private final func Points() -> Void {
    let row: ref<inkHorizontalPanel> = new inkHorizontalPanel();
    let word: ref<inkText> = this.Words(row, this.PointsName(), 0.0, 0.0, 40, n"Medium", //TEXTCOLOR//, 0.5);
    let number: ref<inkText> = this.Words(row, "", 0.0, 0.0, //TITLESIZE//, n"Semi-Bold", //TEXTCOLOR//, 0.5);
    word.SetVAlign(inkEVerticalAlign.Center);
    number.SetVAlign(inkEVerticalAlign.Center);
    number.SetMargin(inkMargin(50.0, 0.0, 0.0, 0.0));
    row.SetName(n"points");
    row.SetFitToContent(true);
    this.Place(row, this.m_canvas, //POINTSAT//);
    row.SetAnchorPoint(Vector2(1.0, 0.5));
    this.m_points = number;
  }

  private final func Box(parent: ref<inkCompoundWidget>, edge: HDRColor, fill: HDRColor) -> Void {
    let i: Int32 = 0;
    while i < 2 {
      let side: ref<inkRectangle> = new inkRectangle();
      side.SetSize(Vector2(32.0, 32.0));
      side.SetAnchor(inkEAnchor.Fill);
      side.SetHAlign(inkEHorizontalAlign.Fill);
      side.SetVAlign(inkEVerticalAlign.Fill);
      side.SetTintColor(i == 0 ? edge : fill);
      if i == 1 {
        side.SetMargin(inkMargin(3.0, 3.0, 3.0, 3.0));
      };
      side.Reparent(parent);
      i += 1;
    };
  }

  private final func ResetButton() -> Void {
    let button: ref<inkCanvas> = new inkCanvas();
    button.SetName(n"reset");
    button.SetSize(Vector2(//RESETSIZE//));
    button.SetInteractive(true);
    this.Place(button, this.m_canvas, //RESETAT//);
    this.Box(button, HDRColor(0.2, 0.5, 0.55, 1.0), HDRColor(0.02, 0.05, 0.07, 1.0));
    this.m_resetText = this.Words(button, GetLocalizedText("LocKey#15464"), //RESETMIDDLE//, 36, n"Medium", //TEXTCOLOR//, 0.5);
    button.RegisterToCallback(n"OnRelease", this, n"OnResetRelease");
    button.RegisterToCallback(n"OnEnter", this, n"OnResetEnter");
    button.RegisterToCallback(n"OnLeave", this, n"OnResetLeave");
  }

  private final func Hints() -> Void {
    let place: ref<inkCanvas> = new inkCanvas();
    place.SetName(n"hints");
    place.SetFitToContent(true);
    place.SetHAlign(inkEHorizontalAlign.Right);
    place.SetAnchor(inkEAnchor.BottomRight);
    place.SetAnchorPoint(Vector2(1.0, 1.0));
    place.SetRenderTransformPivot(Vector2(1.0, 1.0));
    place.SetMargin(inkMargin(0.0, 0.0, 100.0, 40.0));
    place.Reparent(this.m_canvas);
    this.m_hintsAt = place;
  }

  // Said again, a hint takes the key of the moment and is not there twice.
  private final func DrawHints() -> Void {
    if !IsDefined(this.m_hints) {
      return;
    };
    this.m_hints.AddButtonHint(n"click", GetLocalizedText("UI-ScriptExports-Buy0"));
    this.m_hints.AddButtonHint(n"secondaryAction", GetLocalizedText("LocKey#93125"));
    this.m_hints.AddButtonHint(n"cancel", GetLocalizedText("UI-UserActions-Close"));
  }

  private final func Tip() -> Void {
    let tip: ref<inkCanvas> = new inkCanvas();
    let lines: ref<inkVerticalPanel> = new inkVerticalPanel();
    tip.SetName(n"tip");
    tip.SetSize(Vector2(860.0, 100.0));
    tip.SetVisible(false);
    this.Place(tip, this.m_canvas, 0.0, 0.0);
    this.Box(tip, HDRColor(0.2, 0.5, 0.55, 1.0), HDRColor(0.02, 0.03, 0.05, 1.0));
    lines.SetName(n"lines");
    lines.SetFitToContent(true);
    lines.SetChildOrder(inkEChildOrder.Forward);
    lines.SetMargin(inkMargin(40.0, 34.0, 0.0, 0.0));
    lines.Reparent(tip);
    this.m_tip = tip;
    this.m_tipLines = lines;
  }

  // Only the game knows how high the lines are, and only once it has laid them out. It tells nobody, so the box asks at
  // every beat of an animation that changes nothing, for as long as it is up.
  private final func WatchTip(isUp: Bool) -> Void {
    let still: ref<inkAnimTransparency>;
    let beat: ref<inkAnimDef>;
    let options: inkAnimOptions;
    if IsDefined(this.m_tipTick) {
      this.m_tipTick.Stop();
      this.m_tipTick = null;
    };
    if !isUp {
      return;
    };
    still = new inkAnimTransparency();
    still.SetStartTransparency(1.0);
    still.SetEndTransparency(1.0);
    still.SetDuration(0.02);
    beat = new inkAnimDef();
    beat.AddInterpolator(still);
    options.loopType = inkanimLoopType.Cycle;
    options.loopInfinite = true;
    this.m_tipTick = this.m_tip.PlayAnimationWithOptions(beat, options);
    this.m_tipTick.RegisterToCallback(inkanimEventType.OnStartLoop, this, n"OnTipTick");
    this.SizeTip();
  }

  protected cb func OnTipTick(anim: ref<inkAnimProxy>) -> Bool {
    this.SizeTip();
  }

  private final func SizeTip() -> Void {
    let size: Vector2 = this.m_tipLines.GetDesiredSize();
    let w: Float = (size.X < 1.0 ? 780.0 : MaxF(size.X, 300.0)) + 80.0;
    let h: Float = (size.Y < 1.0 ? this.m_tipGuess : size.Y) + 70.0;
    let now: Vector2 = this.m_tip.GetSize();
    if AbsF(now.X - w) < 0.5 && AbsF(now.Y - h) < 0.5 {
      return;
    };
    this.m_tip.SetSize(Vector2(w, h));
  }

  private final func Line(text: String, size: Int32, weight: CName, color: HDRColor, above: Float) -> ref<inkText> {
    let label: ref<inkText> = this.Words(this.m_tipLines, text, 0.0, 0.0, size, weight, color, 0.0);
    label.SetLetterCase(textLetterCase.OriginalCase);
    label.SetWrapping(true, 780.0);
    label.SetAnchorPoint(Vector2(0.0, 0.0));
    label.SetMargin(inkMargin(0.0, above, 0.0, 0.0));
    this.m_tipGuess += Cast<Float>(size) * 1.3 + above;
    return label;
  }

  // The game's texts have marks for colours and keys, which a plain text would show as they are written.
  private final static func Plain(text: String) -> String {
    let from: Int32 = StrFindFirst(text, "<");
    while from >= 0 {
      let rest: String = StrMid(text, from);
      let to: Int32 = StrFindFirst(rest, ">");
      let put: String = "";
      if to < 0 {
        return text;
      };
      if StrBeginsWith(rest, "<Input") {
        put = "[" + StrBeforeFirst(StrAfterFirst(StrLeft(rest, to), "actionName=\""), "\"") + "]";
      };
      if StrBeginsWith(rest, "<br") {
        put = "\n";
      };
      text = StrLeft(text, from) + put + StrMid(rest, to + 1);
      from = StrFindFirst(text, "<");
    };
    return text;
  }

  // --- how it stands ---

  public final func Draw() -> Void {
    let i: Int32 = 0;
    while i < ArraySize(this.m_cells) {
      this.DrawCell(i);
      i += 1;
    };
    i = 0;
    while i < ArraySize(this.m_wires) {
      let from: ref<PerkInfo> = this.m_screen.Find(this.m_ends[i].from);
      let to: ref<PerkInfo> = this.m_screen.Find(this.m_ends[i].to);
      let state: CName = n"Default";
      if this.m_keeper.IsFull(from) || this.m_keeper.IsOpen(this.m_screen, to) {
        state = this.m_keeper.Level(to) > 0 ? n"Bought" : n"Available";
      };
      this.Paint(this.m_wires[i], state);
      i += 1;
    };
    this.m_points.SetText(IntToString(this.m_keeper.Points(this.m_screen)));
    this.DrawTip();
  }

  private final func DrawCell(index: Int32) -> Void {
    let perk: ref<PerkInfo> = this.m_screen.perks[index];
    let cell: wref<inkCompoundWidget> = this.m_cells[index];
    let level: Int32 = this.m_keeper.Level(perk);
    let open: Bool = this.m_keeper.IsOpen(this.m_screen, perk);
    let state: String = "";
    let i: Int32 = 0;
    if !open {
      state = "Locked";
    } else {
      if level > 0 {
        state = //SMALL// ? "Bought" : (this.m_keeper.IsFull(perk) ? "FullyInvested" : "PartiallyInvested");
      };
    };
    if index == this.m_over {
      state += "Hover";
    };
    if Equals(state, "") {
      state = "Default";
    };
    cell.SetState(StringToName(state));
    while i < cell.GetNumChildren() {
      this.Paint(cell.GetWidgetByIndex(i), StringToName(state));
      i += 1;
    };
    if IsDefined(this.m_locks[index]) {
      this.m_locks[index].SetVisible(!open);
    };
    if IsDefined(this.m_counts[index]) {
      this.m_counts[index].SetText(IntToString(level) + "/" + IntToString(ArraySize(perk.effects)));
    };
  }

  private final func DrawTip() -> Void {
    let bright: HDRColor = HDRColor(0.85, 0.95, 1.0, 1.0);
    let dim: HDRColor = HDRColor(0.45, 0.58, 0.63, 1.0);
    let gold: HDRColor = HDRColor(1.0, 0.84, 0.26, 1.0);
    let red: HDRColor = HDRColor(1.0, 0.38, 0.35, 1.0);
    let perk: ref<PerkInfo>;
    let level: Int32;
    let most: Int32;
    let needs: String;
    let side: Float;
    let i: Int32 = 0;
    this.m_tip.SetVisible(this.m_over >= 0);
    if this.m_over < 0 {
      this.WatchTip(false);
      return;
    };
    perk = this.m_screen.perks[this.m_over];
    level = this.m_keeper.Level(perk);
    most = ArraySize(perk.effects);
    this.m_tipLines.RemoveAllChildren();
    this.m_tipGuess = 0.0;
    this.Line(PerkKeeper.Say(perk.title), 50, n"Semi-Bold", //TEXTCOLOR//, 0.0);
    if most > 1 {
      this.Line(GetLocalizedText("LocKey#6865") + " " + IntToString(level) + "/" + IntToString(most), 34, n"Medium", dim, 4.0);
    };
    while i < most {
      this.LevelText(this.Line("", 38, n"Medium", i < level || most == 1 ? bright : dim, i == 0 ? 22.0 : 14.0), perk, i);
      i += 1;
    };
    if level >= most {
      this.Line(GetLocalizedText(most > 1 ? "LocKey#54236" : "LocKey#54235"), 36, n"Medium", gold, 26.0);
    } else {
      if !this.m_keeper.IsOpen(this.m_screen, perk) {
        i = 0;
        while i < ArraySize(perk.needs) {
          let need: ref<PerkInfo> = this.m_screen.Find(perk.needs[i]);
          if IsDefined(need) && !this.m_keeper.IsFull(need) {
            needs += (Equals(needs, "") ? " " : ", ") + PerkKeeper.Say(need.title);
          };
          i += 1;
        };
        this.Line(GetLocalizedText("LocKey#93121") + needs, 36, n"Medium", red, 26.0);
      };
      this.Line(this.PointsName() + ": " + IntToString(perk.cost), 36, n"Medium", this.m_keeper.Points(this.m_screen) >= perk.cost ? //TEXTCOLOR// : red, i > 0 ? 14.0 : 26.0);
    };
    // Beside the perk, where there is room, and never over the edge of the page.
    side = this.m_cells[this.m_over].GetWidth() * 0.5 + 40.0;
    if perk.x + side + 880.0 <= 3800.0 {
      this.m_tip.SetAnchorPoint(Vector2(0.0, perk.y / 2160.0));
      this.m_tip.SetMargin(inkMargin(perk.x + side, perk.y, 0.0, 0.0));
    } else {
      this.m_tip.SetAnchorPoint(Vector2(1.0, perk.y / 2160.0));
      this.m_tip.SetMargin(inkMargin(perk.x - side, perk.y, 0.0, 0.0));
    };
    this.WatchTip(true);
  }

  // What a level does: the game's own text in the player's language where it is the game's level, else the mod's.
  private final func LevelText(label: ref<inkText>, perk: ref<PerkInfo>, level: Int32) -> Void {
    let own: String = NotEquals(perk.keys[level], "") ? PerkScreenPopup.Plain(GetLocalizedText(perk.keys[level])) : "";
    let record: ref<NewPerkLevelUIData_Record>;
    let numbers: ref<UILocalizationDataPackage>;
    if Equals(own, "") {
      label.SetText(PerkKeeper.Say(perk.texts[level]));
      return;
    };
    if TDBID.IsValid(perk.numbers[level]) {
      record = TweakDBInterface.GetNewPerkLevelUIDataRecord(perk.numbers[level]);
    };
    if !IsDefined(record) {
      label.SetText(own);
      return;
    };
    numbers = UILocalizationDataPackage.FromNewPerkUIDataPackage(record);
    numbers.EnableNotReplacedWorkaround();
    label.SetText(own + "{__empty__}");
    if numbers.GetParamsCount(true) > 0 {
      label.SetTextParameters(numbers.GetTextParams());
    };
  }

  // --- the pointer ---

  private final func PerkAt(evt: ref<inkPointerEvent>) -> Int32 {
    let i: Int32 = 0;
    while i < ArraySize(this.m_cells) {
      if Equals(evt.GetCurrentTarget().GetName(), this.m_cells[i].GetName()) {
        return i;
      };
      i += 1;
    };
    return -1;
  }

  private final func Sound(name: CName) -> Void {
    GameInstance.GetAudioSystem(this.GetGame()).Play(name);
  }

  protected cb func OnPerkEnter(evt: ref<inkPointerEvent>) -> Bool {
    this.m_over = this.PerkAt(evt);
    if this.m_over >= 0 {
      this.DrawCell(this.m_over);
      this.Sound(n"ui_menu_hover");
    };
    this.DrawTip();
  }

  protected cb func OnPerkLeave(evt: ref<inkPointerEvent>) -> Bool {
    let was: Int32 = this.PerkAt(evt);
    // Another perk may have been entered first.
    if this.m_over == was {
      this.m_over = -1;
    };
    if was >= 0 {
      this.DrawCell(was);
    };
    this.DrawTip();
  }

  protected cb func OnPerkRelease(evt: ref<inkPointerEvent>) -> Bool {
    let at: Int32 = this.PerkAt(evt);
    let perk: ref<PerkInfo>;
    if at < 0 {
      return false;
    };
    perk = this.m_screen.perks[at];
    if evt.IsAction(n"click") {
      if this.m_keeper.IsFull(perk) {
        return false;
      };
      if this.m_keeper.Buy(this.m_screen, perk) {
        this.Sound(this.BuySound(perk));
        this.Draw();
      } else {
        this.Sound(n"ui_menu_perk_buy_fail");
      };
    };
    if evt.IsAction(n"secondaryAction") {
      this.GiveBack(perk);
    };
  }

  // The middle mouse button gives a perk back on the game's own perk screens, whose input is not there in a popup.
  private cb func OnKey(event: ref<KeyInputEvent>) {
    if this.m_isUp && this.m_over >= 0 && Equals(event.GetKey(), EInputKey.IK_MiddleMouse) && Equals(event.GetAction(), EInputAction.IACT_Press) {
      this.GiveBack(this.m_screen.perks[this.m_over]);
    };
  }

  private final func GiveBack(perk: ref<PerkInfo>) -> Void {
    if this.m_keeper.Sell(this.m_screen, perk) {
      this.Sound(n"ui_menu_perk_buy");
      this.Draw();
    } else {
      this.Sound(n"ui_menu_perk_buy_fail");
    };
  }

  private final func BuySound(perk: ref<PerkInfo>) -> CName {
//SOUNDS//
    return this.m_keeper.IsFull(perk) ? n"ui_menu_perk_buy_major_max" : n"ui_menu_perk_buy_major_tier";
  }

  // The first press asks, the second does it.
  protected cb func OnResetRelease(evt: ref<inkPointerEvent>) -> Bool {
    if !evt.IsAction(n"click") {
      return false;
    };
    if this.m_sure {
      this.m_keeper.Reset(this.m_screen);
      this.Sound(n"ui_menu_perk_buy");
    };
    this.m_sure = !this.m_sure;
    this.m_resetText.SetText(GetLocalizedText(this.m_sure ? "UI-ResourceExports-Confirm" : "LocKey#15464"));
  }

  protected cb func OnResetEnter(evt: ref<inkPointerEvent>) -> Bool {
    this.m_resetText.SetTintColor(HDRColor(1.0, 0.84, 0.26, 1.0));
    this.Sound(n"ui_menu_hover");
  }

  protected cb func OnResetLeave(evt: ref<inkPointerEvent>) -> Bool {
    this.m_sure = false;
    this.m_resetText.SetTintColor(//TEXTCOLOR//);
    this.m_resetText.SetText(GetLocalizedText("LocKey#15464"));
  }
}
`;
