---
title: New strike animations (research)
---

# New strike animations for V and NPCs

Research for the owner, 2026-12-17, for the martial arts mod ([Paired animations](../design/paired-animations.html)). Read from game 2.51's files and its decompiled scripts, and from ArchiveXL's source. **Tried in the game on 2026-12-18:** [S1](../testing.html#new-strikes-and-a-third-person-kick-s1) passed: a style with a switch gives V new strikes with nothing replaced, a key of the mod's own starts a chosen move, and a kick plays seen from outside. The rest of this page is read from the files.

## Short answer

**A mod can give V new strikes without replacing the game's.** It adds an animation set that is only used while a named switch is on. The set holds clips with the game's own names, such as `combo_attack_01`. While the switch is on, the fists play our clips; when it is off, they play the game's. The game does this itself to give each weapon its own swings.

**Your own buttons can pick the move.** The script that starts an attack sends two numbers, the attack type and the number in the combo. A mod can send its own.

**Kicks are not strikes.** Tried in the game on 2026-12-18 (S1-R2): our kick started as a strike, with its sound, but V's legs did not move in first person. The strike layer moves V's upper body only, so kicks, knees and sweeps play as workspots, seen from outside ([The view for kicks](../design/paired-animations.html#the-view-for-kicks)).

## How V's strike is chosen

| Step | What happens | Where |
|---|---|---|
| 1. Button | The input sets a flag: light, strong, block and so on | `MeleeTransition.WantsToLightAttack` and the like, `meleeTransitions.swift` |
| 2. State | The flag enters a melee state. Each state has an attack type, 0 to 12: combo, strong, final, block, safe, slide, crouch, jump, sprint, fall, throw, dodge, equip | `GetAttackType` |
| 3. Timing and damage | The state's name and the combo number name an attack record on the held weapon. It holds the times, the hit's box and the reach | `GetAttackRecord`; `FistsAttacks.FistsComboAttack1` |
| 4. Animation | The attack type, the combo number and the times go to the animation graph | `SendAnimationSlotData` |
| 5. Clip name | A small table turns the two numbers into a name: 0 and 0 give `combo_attack_01` | `player_melee_attacks.csv`, 50 rows; two more tables for a hit and a deflected hit |
| 6. The clip | V carries 120 animation sets, most with a switch. Every weapon's set has the same clip names, and the one whose switch is on is used | `player_ma_fpp.ent`; `pma_fists.anims` has the switch `w_melee_fists` |

**Where the switch comes from:** it is the weapon's `friendlyName` in TweakDB (`Items.Player_Fists` has `w_melee_fists`, the katana `w_melee_katana`). Of V's 64 weapon switches, 47 are a weapon's `friendlyName`, and most of the rest are shared base sets and left-hand guns. Script can also set one by name (`AnimWrapperWeightSetter`), as the game does for the target's body size before a finisher.

**How a mod adds a set:** ArchiveXL's `animations:` list takes an entity, a set, a priority and `vars`, the switches. It adds the set when V is made, and changes no game file:

```yaml
animations:
  - entity: base\characters\entities\player\player_ma_fpp.ent
    set: my_mod\animations\pma_my_style.anims
    vars: [ my_style ]
    priority: 64
```

The game's dual wield sets use priority 64 and two switches at once, over the weapons' 128. So a lower number seems to win (**unverified**).

## Ways to add a strike

| | A. A style with a switch | B. A weapon of its own | C. The gesture table |
|---|---|---|---|
| How | Our set, with a switch the script turns on | A copy of the fists in TweakDB with its own `friendlyName`, attacks and finisher | A new row in `ad_hoc_animations.csv`, asked for by number |
| Hits and timing | The fists' own attack records | Its own records for every move | None. The mod works out the hit |
| How many moves | About 40 names for each style, and a style for each stance | The same, for each weapon | One row each |
| Moves in a row | The melee states already chain combos | The same | Each must end before the next starts |
| Clashes with other mods | None found | None found | The table is one file, so two mods that add rows clash |
| Best for | Stances, changed in a fight | The mod's main weapon | Gestures, spells, a push |

**Recommended: A and B together.** A "martial arts" weapon gives each move its own damage, reach and timing. Switches on top of it change stance.

C is how the modder's kit does it ([Gesture kit notes](gesture-kit-notes.html)). It suits a one-hand gesture that must not touch the held weapon.

## Your own buttons

1. The mod listens for its own inputs and decides the move: a style, an attack type and a number.
2. It sets the game's attack flag, so the melee state starts as if the attack button was pressed. The state still checks that the weapon has a record for that attack, that no attack cooldown runs and that V is not healing.
3. It wraps `SendAnimationSlotData` to send the chosen move's numbers, and `GetAttackRecord` to give that move's record.

A combo is then the mod's own rule: the attack record says when the next attack may start (`attackWindowClosed`, 0.4 s in a fist combo), and the mod says what it leads to. A throw or a finisher leaves this path and starts a pair.

## What a strike clip must hold

Measured on `pma_fists.anims` and `pma_default_melee_weapon.anims` (five or six attacks each):

| Part | In the game's strikes |
|---|---|
| Both arms and hands | Move |
| The arms' control bones (`..._IK_JNT`, `..._PoleVector_JNT`) | Move with the arms. A clip without them may show no arm, as another modder found. Our player clips write them already (anim-core `controls.ts`) |
| The camera | Moves a little |
| Hips, legs, head | Do not move |
| Length | 1 to 1.8 s, with the hit early and a long recovery |

Each attack also has a `_hit` and a `_deflect` clip. Without ours, the game's own would likely play there (**unverified**).

**Kicks on V:** if the strike layer ignores the legs, a kick has to be a workspot clip, which moves the whole body but holds V in place while it plays. Short kicks may still feel right that way, seen from outside: [The view for kicks](../design/paired-animations.html#the-view-for-kicks).

## NPCs

An NPC's action names an animation (`Combo01MeleeAttackLight01`). A table of 820 rows, `action_animation.csv`, turns that into a clip name (`melee_combo_01_p1`), a blend time and more. The game reads a compiled copy of it (`action_animation.actionanimdb`), shared by every NPC, so a mod should leave it alone.

The same switch idea fits: our set on the NPC, with the game's clip names, and a switch turned on for our fighters. The game turns such switches on by faction (`Affiliation.AnimWrappers`), by a character's package (`AnimationWrapperOverrides`), or from script (`SetAnimWrapperWeight`). Their own rules for which attack to use are TweakDB records, so a martial artist can have his own list of moves.

## Next: a probe (S1)

One small mod, no REDnode:

1. Two clips for V: the game's katana swing as `combo_attack_01`, easy to tell from a punch, and a kick from the game's people, put on V's skeleton, as `combo_attack_02`. Switch `edge_style`.
2. A key turns the switch on and off while V's fists are up.
3. Another key starts the kick directly, through the two numbers.
4. A third key plays the kick as a workspot, with the view pulled back.

| It answers | Why it matters |
|---|---|
| Does our swing play, and the game's punch come back when the switch is off? | Way A |
| How fast is a change of switch? | Changing stance in a fight |
| Do V's legs show in the kick? | Kicks as strikes, or as workspots |
| Does the key start the chosen move? | The mod's own buttons |

## Sources

| Source | What from it |
|---|---|
| Game 2.51, through REDbridge 0.24.0 | The tables, V's sets and switches, the clips' bones, TweakDB |
| The game's decompiled scripts | `meleeTransitions.swift`, `upperBodyTransitions.swift`, `finisher.swift` |
| [ArchiveXL's source](https://github.com/psiberx/cp2077-archive-xl/tree/main/src/App/Extensions/Animation) | The `animations` list and `vars` |
| A gesture kit from a fellow modder | The pointer to the table folder, and the arm bones |
