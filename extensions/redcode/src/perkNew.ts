// New perks in the game's own trees (docs/design/perk-trees.md, PT5): their names, and the part of the mod's script that
// tells the game of them and keeps them over a reset and over a save made without the mod. No imports of Node.

/** A new perk's name in the editor's file. In the game it carries the mod's name: `newPerkType`. */
const NewId = /^New\.(perk_[1-9]\d{0,3})$/;
export const isNewPerk = (id: string): boolean => NewId.test(id);
/** What the mod's code calls it, "perk_1". */
export const newPerkWord = (id: string): string => NewId.exec(id)![1];
/** Its name in the game's list of perks, which is its record's and its quest fact's too. */
export const newPerkType = (id: string, own: string): string => `${own}_${newPerkWord(id)}`;

/** The new perks an Apply has written before, by their names in the file: a save may hold them. */
export type BornPerks = Record<string, { tree: string; name: string }>;
export function cleanBorn(v: unknown): BornPerks {
  const out: BornPerks = {};
  for (const [id, b] of Object.entries(v && typeof v === "object" ? (v as Record<string, { tree?: unknown; name?: unknown } | undefined>) : {})) {
    if (isNewPerk(id) && typeof b?.tree === "string" && /^\w+$/.test(b.tree)) out[id] = { tree: b.tree, name: String(b.name ?? "").slice(0, 200) };
  }
  return out;
}

/** A number of its own for the mod to begin at: two mods that count from the same one would take each other's. The save goes by the name. */
function firstNumber(own: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < own.length; i++) h = Math.imul(h ^ own.charCodeAt(i), 0x01000193) >>> 0;
  return 1000 + (h % 20000);
}

/** `names`: the perks there are, each after those it needs. `gone`: those the modder has taken out since. */
export function newPerkScript(own: string, names: readonly string[], gone: readonly string[]): string {
  const list = (all: readonly string[]): string => `[${all.map((n) => `n"${n}"`).join(", ")}]`;
  const fill: Record<string, string> = { OWN: own, MODULE: /^\d/.test(own) ? `m_${own}` : own, NAMES: list(names), GONE: list(gone), FIRST: String(firstNumber(own)) };
  // An empty list has no type the compiler could tell.
  return Script.replace(/^(.*)\/\/(NAMES|GONE)\/\/.*\n/gm, (line, _, k: string) => (fill[k] === "[]" ? "" : line)).replace(/\/\/([A-Z]+)\/\//g, (_, k: string) => fill[k]);
}

const Script = `
// Tells the game the names of the new perks. The numbers are for this run of the game only: a save goes by the name.
public class EdgePerksNames extends ScriptableService {
  private cb func OnInitialize() {
    EdgePerksNames.Add();
  }

  public final static func All() -> array<CName> {
    let all: array<CName>;
    all = //NAMES//;
    return all;
  }

  // Perks of an earlier version of the mod: V gets their points back.
  public final static func Gone() -> array<CName> {
    let gone: array<CName>;
    gone = //GONE//;
    return gone;
  }

  public final static func Add() -> Void {
    let list: ref<ReflectionEnum> = Reflection.GetEnum(n"gamedataNewPerkType");
    if !IsDefined(list) {
      return;
    };
    for name in EdgePerksNames.All() {
      EdgePerksNames.AddOne(list, name);
    }
    for name in EdgePerksNames.Gone() {
      EdgePerksNames.AddOne(list, name);
    }
  }

  private final static func AddOne(list: ref<ReflectionEnum>, name: CName) -> Void {
    let number: Int64 = Cast<Int64>(//FIRST//);
    let free: Bool = false;
    for one in list.GetConstants() {
      if Equals(one.GetName(), name) {
        return;
      };
    }
    while !free {
      free = true;
      for one in list.GetConstants() {
        if one.GetValue() == number {
          free = false;
        };
      }
      if !free {
        number += Cast<Int64>(1);
      };
    };
    list.AddConstant(name, number);
  }

  // The records were read before the names were there.
  public final static func Ready() -> Void {
    EdgePerksNames.Add();
    for name in EdgePerksNames.All() {
      TweakDBManager.UpdateRecord(EdgePerksNames.Record(name));
    }
    for name in EdgePerksNames.Gone() {
      TweakDBManager.UpdateRecord(EdgePerksNames.Record(name));
    }
  }

  public final static func Record(name: CName) -> TweakDBID {
    return TDBID.Create("NewPerks." + NameToString(name));
  }

  // Its number in the game's list, or -1. The game's own way from a number to a name does not know names added to the list.
  public final static func Number(name: CName) -> Int32 {
    let list: ref<ReflectionEnum> = Reflection.GetEnum(n"gamedataNewPerkType");
    if IsDefined(list) {
      for one in list.GetConstants() {
        if Equals(one.GetName(), name) {
          return Cast<Int32>(one.GetValue());
        };
      }
    };
    return -1;
  }

  // False when the game does not know the perk: nothing may be done by a number that is another perk's.
  public final static func Find(name: CName, out perk: gamedataNewPerkType) -> Bool {
    let record: ref<NewPerk_Record> = TweakDBInterface.GetNewPerkRecord(EdgePerksNames.Record(name));
    if !IsDefined(record) {
      return false;
    };
    perk = record.Type();
    return EnumInt(perk) == EdgePerksNames.Number(name);
  }

  public final func Level(perk: CName) -> Int32 {
    let player: ref<GameObject> = GetPlayer(GetGameInstance());
    let data: ref<PlayerDevelopmentData>;
    let type: gamedataNewPerkType;
    if !IsDefined(player) {
      return 0;
    };
    data = PlayerDevelopmentSystem.GetData(player);
    if !IsDefined(data) || !EdgePerksNames.Find(StringToName("//OWN//_" + NameToString(perk)), type) {
      return 0;
    };
    return data.IsNewPerkBought(type);
  }
}

// For the mod's own code, with: import EdgePerks.<the module's name>.*
public abstract class TreePerks {
  // How often V has bought a new perk: TreePerks.Level(n"perk_1").
  public final static func Level(perk: CName) -> Int32 {
    // Through the service: called from REDnode there is no object here, and the game's database ends the game without one.
    let names: ref<EdgePerksNames> = GameInstance.GetScriptableServiceContainer().GetService(n"EdgePerks.//MODULE//.EdgePerksNames") as EdgePerksNames;
    return IsDefined(names) ? names.Level(perk) : 0;
  }
}

// What becomes of the new perks in a save. Each one's level is a quest fact too, which a save made without the mod keeps,
// while the game forgets the perk there and its points with it.
public abstract class EdgePerksKeep {
  private final static func Fact(name: CName) -> Int32 {
    return GameInstance.GetQuestsSystem(GetGameInstance()).GetFact(name);
  }
  private final static func Note(name: CName, level: Int32) -> Void {
    if EdgePerksKeep.Fact(name) != level {
      GameInstance.GetQuestsSystem(GetGameInstance()).SetFact(name, level);
    };
  }

  // A perk was bought or given back.
  public final static func Changed(perk: gamedataNewPerkType, level: Int32) -> Void {
    for name in EdgePerksNames.All() {
      if EnumInt(perk) == EdgePerksNames.Number(name) {
        EdgePerksKeep.Note(name, level);
      };
    }
    for name in EdgePerksNames.Gone() {
      if EnumInt(perk) == EdgePerksNames.Number(name) {
        EdgePerksKeep.Note(name, level);
      };
    }
  }

  // As the game's own reset does it, which ends at the last number of its own.
  public final static func Reset(data: ref<PlayerDevelopmentData>, owner: wref<GameObject>) -> Void {
    for name in EdgePerksNames.All() {
      EdgePerksKeep.ResetOne(data, owner, name);
    }
  }
  private final static func ResetOne(data: ref<PlayerDevelopmentData>, owner: wref<GameObject>, name: CName) -> Void {
    let perk: gamedataNewPerkType;
    let sold: Int32;
    let back: ref<NewPerkSoldEvent>;
    let locked: ref<NewPerkLockedEvent>;
    if !EdgePerksNames.Find(name, perk) {
      return;
    };
    while data.ForceSellNewPerk(perk, sold) {
      back = new NewPerkSoldEvent();
      back.perkType = perk;
      back.perkLevelSold = sold;
      GameInstance.GetUISystem(owner.GetGame()).QueueEvent(back);
      owner.QueueEvent(back);
    };
    data.LockNewPerk(perk);
    locked = new NewPerkLockedEvent();
    locked.perkType = perk;
    GameInstance.GetUISystem(owner.GetGame()).QueueEvent(locked);
  }

  private final static func GiveBack(data: ref<PlayerDevelopmentData>, name: CName, points: Int32) -> Void {
    let tree: ref<AttributeData_Record> = TweakDBInterface.GetNewPerkRecord(EdgePerksNames.Record(name)).Attribute();
    let relic: Bool = Equals(tree.Type(), gamedataAttributeDataType.EspionageAttributeData);
    data.AddDevelopmentPoints(points, relic ? gamedataDevelopmentPointType.Espionage : gamedataDevelopmentPointType.Primary);
  }

  // Before the trees are put right: perks that are gone, and how much of each perk the game has lost.
  public final static func Before(data: ref<PlayerDevelopmentData>) -> array<Int32> {
    let lost: array<Int32>;
    let any: Bool = false;
    for name in EdgePerksNames.Gone() {
      let perk: gamedataNewPerkType;
      if EdgePerksNames.Find(name, perk) {
        let less: Int32 = EdgePerksKeep.Fact(name) - data.IsNewPerkBought(perk);
        if less > 0 {
          EdgePerksKeep.GiveBack(data, name, less);
          any = true;
        };
        EdgePerksTidy.TakeBack(data, perk);
        EdgePerksKeep.Note(name, 0);
      };
    }
    for name in EdgePerksNames.All() {
      let perk: gamedataNewPerkType;
      let less: Int32 = 0;
      if EdgePerksNames.Find(name, perk) {
        less = Max(EdgePerksKeep.Fact(name) - data.IsNewPerkBought(perk), 0);
        EdgePerksTidy.Cap(data, perk);
      };
      any = any || less > 0;
      ArrayPush(lost, less);
    }
    if any {
      data.EdgePerks_//OWN//_Sweep();
    };
    return lost;
  }

  // And after: what was lost is bought again, or its points come back where V may not have it any more.
  public final static func After(data: ref<PlayerDevelopmentData>, lost: array<Int32>) -> Void {
    let names: array<CName> = EdgePerksNames.All();
    let perk: gamedataNewPerkType;
    let record: ref<NewPerk_Record>;
    let left: Int32;
    let i: Int32 = 0;
    while i < ArraySize(names) {
      if EdgePerksNames.Find(names[i], perk) {
        record = TweakDBInterface.GetNewPerkRecord(EdgePerksNames.Record(names[i]));
        EdgePerksTidy.Close(data, perk);
        data.UnlockFreeNewPerks(record.Attribute().Type());
        left = lost[i];
        while left > 0 && data.IsNewPerkBought(perk) < record.GetLevelsCount() && data.BuyNewPerk(perk, true) {
          left -= 1;
        };
        if left > 0 {
          EdgePerksKeep.GiveBack(data, names[i], left);
        };
        // The next one may need this one.
        data.UnlockFreeNewPerks(record.Attribute().Type());
        EdgePerksKeep.Note(names[i], data.IsNewPerkBought(perk));
      };
      i += 1;
    };
  }
}

// A perk whose name the game did not know stays in the save under the first number there is: as a second entry of another
// perk, or as one of another tree's.
@addMethod(PlayerDevelopmentData)
public final func EdgePerks_//OWN//_Sweep() -> Void {
  let perks: array<SNewPerk>;
  let record: ref<NewPerk_Record>;
  let stray: Bool;
  let i: Int32 = 0;
  let j: Int32;
  let k: Int32;
  while i < ArraySize(this.m_attributesData) {
    perks = this.m_attributesData[i].unlockedPerks;
    j = ArraySize(perks) - 1;
    while j >= 0 {
      record = RPGManager.GetNewPerkRecord(perks[j].type);
      stray = IsDefined(record) && NotEquals(record.Attribute().Type(), this.m_attributesData[i].type);
      k = 0;
      while k < j {
        stray = stray || Equals(perks[k].type, perks[j].type);
        k += 1;
      };
      if stray {
        ArrayErase(this.m_attributesData[i].unlockedPerks, j);
      };
      j -= 1;
    };
    i += 1;
  };
}

@wrapMethod(PlayerDevelopmentData)
public final func ResetNewPerks() -> Void {
  wrappedMethod();
  EdgePerksKeep.Reset(this, this.m_owner);
}

@wrapMethod(PlayerDevelopmentData)
private final func HandleAddingPerkLevel(i: Int32, j: Int32) -> Void {
  wrappedMethod(i, j);
  EdgePerksKeep.Changed(this.m_attributesData[i].unlockedPerks[j].type, this.m_attributesData[i].unlockedPerks[j].currLevel);
}

@wrapMethod(PlayerDevelopmentData)
private final func HandleRemovingPerkLevel(i: Int32, j: Int32) -> Int32 {
  let sold: Int32 = wrappedMethod(i, j);
  EdgePerksKeep.Changed(this.m_attributesData[i].unlockedPerks[j].type, this.m_attributesData[i].unlockedPerks[j].currLevel);
  return sold;
}
`;
