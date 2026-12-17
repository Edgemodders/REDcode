# EDGEanim changelog

What changed in each release of EDGEanim, a REDnode app shipped beside REDcode, for its Nexus page and its GitHub release. The same rules as REDcode's changelog: a line under **Unreleased** with each change a player would notice, grouped **New**, **Changed**, **Fixed**, **Other**; before a release, rename **Unreleased** to `## <version> (<date>)`, with the version from `pack.json`, and add the short Nexus summary under the heading (`<!-- nexus` ... `-->`).

## Unreleased

## 0.2.0 (2026-12-17)

V puts things away when a clip stops, looping parts play as in REDcode, and V is held still while a clip plays. Goes out with REDcode 0.10.19, whose timeline makes the exit clips and the loops. Needs REDnode 0.98.1 or later, Codeware, and REDbridge.

<!-- nexus
New: Stop plays the clip's exit first, such as V putting the phone away, before V is let go
New: A clip with a looping part from REDcode's timeline plays once, then repeats that part
Fixed: V can no longer draw, swap or aim a weapon, or turn the view, while a clip plays on V
Fixed: A clip's camera moves V's view in the game again
Fixed: Your custom animations stay listed after REDcode is closed
Needs: REDnode 0.98.1 or later, Codeware and REDbridge (REDcode installs it), on game 2.5
-->

**New**

- **Stop puts things away first:** when the clip playing on V has an exit clip (REDcode's Exit Clip, the clip played backwards), Stop plays it before V is let go. V lowers the phone and puts it away instead of losing it at once.
- A clip with a looping part (REDcode's timeline, **Loop** on one of its clips) plays as it does in REDcode: the clip once, then that part over and over.

**Fixed**

- A Camera track in a clip on V moves V's view again in the game: the quieter scene state tried for weapon swaps gave the view to the mouse, so it is no longer used.
- V can no longer draw, swap or fire a weapon, aim, or turn the view while a clip plays on V, and gets it all back however the clip ends. Aiming took a held item out of V's hand, and the mouse tilted the clip's view.
- Stop with an exit clip plays it once, and V is let go from standing still: it played twice, and then started again for a moment at its end. Make the exit clip again in REDcode for the still end.
- Closing REDcode's window no longer empties **Custom animations**: with no REDcode project open, the pack keeps using the last REDcode project it made clips in, and its line says so.

## 0.1.0 (2026-12-02)

The first release: make animations from your words with Uthana and play them in the running game, on a character in front of V or on V. The in-game half of REDcode's animations, whose timeline and editor work on the same clips. Needs REDnode 0.68.0 or later (0.78.0 for clips on V), Codeware, and REDbridge, which REDcode installs.

<!-- nexus
New: Pick a character, spawn them in front of V, type what they should do and press Generate
New: The motion is made from your words on the game's own skeleton, swapped into the running game and played at once
New: Clips for V on V's own skeleton, played on V in first person (REDnode 0.78.0 or later)
New: Custom animations lists the clips made for that body, ready to play again or to pack into a mod
Needs: REDnode 0.68.0 or later, Codeware, REDbridge (REDcode installs it) and a motion service key, on game 2.5
-->
<!-- The Nexus summary above names no AI service: Nexus Mods took the first page (39316) down on 2026-12-02 for
     naming one, which it counts as an advertisement. Keep service names off the Nexus page, its files and this
     summary; the wiki names them. -->

**New**

- The first version: pick a character (the Trauma Team medic, a corpo plaza man or woman, or another record on a man's or woman's rig) and **Spawn** them 3 m in front of V, on the ground even where it slopes (on a slope the clips played in the air).
- Say what they should do and **Generate**: Uthana makes the motion from your words on the game's own skeleton (with your Uthana key; $0.10 a second, charged only when it finishes). The clip goes into REDcode's open project, or the app's own when none is open, is swapped into the running game and plays at once.
- **V (woman's body)** and **V (man's body)** in the character list: **Generate** makes clips for V, on V's own skeleton (the game does not play NPC clips on V), and **Play** plays them on V; **Stop** gives V back. Needs REDnode 0.78.0 or later. V plays them in first person for now: a third-person view is still to come in REDnode.
- **Custom animations** lists the clips made for that character's rig, newest first, with their words: pick one and **Play**, or **Stop**. Works with REDcode closed.
- While a clip is being made, **Generate** is greyed out with a spinner, the stage and the time so far, a progress bar and a line saying what it is doing, and its tooltip says it is generating (with a REDnode that has tooltips, REDnode #55); the other buttons wait until it ends.
- The character keeps facing V when a clip starts, and every clip asks Uthana for feet that respect the ground (lifting a leg, stepping, running and jumping are fine; floating and sliding are not). **Upper body only** holds the legs still for arm motions. **In place** keeps the character where they stand without sliding their feet: only the travel across the floor is taken out, so their hips and feet move as Uthana made them, dances included.
