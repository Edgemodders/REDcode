# Changelog

What changed in each release of `@edgemodders/lipsync-core`. Changes are grouped as **New**, **Changed**, **Fixed** and **Other**.

## Unreleased

**New**

- **Made lines into the game** (`writeLine`): an EDGEwave take written into a WolvenKit project as the game's lip sync, a clip in the speaker's set built on a game clip of the speaker's head, with a record beside it (`madeLines` reads them back), and, for an id it made (`madeStringId`), the line's subtitle registered in the project's own files (`registerLines`). `scripts/check-write.mjs` checks it against the game.
- **A made line's voice** (`writeLine`'s `makeWem`, `voiceLine`, `madeLineVoice`): its `.wem` beside the set, made by the caller's maker, and listed in the project's voice-over map.
- **Lips from the voice** (`voiceClip`, `lipsOfTake`): a WAV into the game's lip sync tracks through NVIDIA's Audio2Face-3D in a container on this PC (`startFaceServer`, `stopFaceServer`, `pullFaceImage`), written with `writeLine`'s `lips` or into a line already there (`lipsOfLine`), and shown again from its record (`madeClip`).
- **Changes by hand over a line's lips** (`editLips`, `readLipEdits`): a stretch made stronger, moved in time or smoothed, and one curve pulled, as steps kept in the line's record (`writeLine`'s and `lipsOfLine`'s `edits`). `scripts/check-edits.mjs` checks them.
- **Reading the game's lip sync** through REDbridge: the characters that have lip sync, by voice tag (`lipsyncCharacters`), a character's lines scene by scene with their words and voice files (`lipsyncLines`), and one line's clip as curves (`lipsyncClip`, `sampleTrack`).
- **A head to play it on:** a character's head from the game by its face rig or appearance, exported as glTF (`headModel`), and a face solver that turns a clip's track values into the head's bones (`faceSolver`), written from the rules in plain words.
- **Lip sync from a spoken line:** when each letter is spoken into 13 mouth shapes and the game's lip sync tracks (`speechClip`, `mouthEvents`), and Audio2Face's ARKit shapes into the game's poses (`arkitClip`).
- **Ways in from other files:** a voice file to its line's lip sync (`lipsyncOfVoice`), a lip sync set to its character and scene (`lipsyncOfSet`, `lipsyncSetLanguage`), a character's clip to its scene (`lipsyncOfClip`).
- `callOf` takes REDcode's bridge client or REDnode's `kernel.bridge()`; `setLipsyncCacheDir` says where exports are kept.

**Other**

- Moved from EDGEfab (`src/core/lipsync`, never released there) on 2026-11-22.
