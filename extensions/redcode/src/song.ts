// The Startup Editor's menu music (docs/design/startup-editor.md, SU3): a WAV read and cut to the part that repeats, and the
// script that plays it in the game's main menu. No imports of Node: the page hears the very same samples that Apply writes.

import type { StartupSong } from "./startupTypes";

/** 16 bits, both sides in turn: left, right, left, right. What towav.ps1 makes of any file. */
export interface Samples {
  rate: number;
  data: Int16Array;
}
export const SongRate = 48000;
/** Shorter than this the script would start it all the time. */
export const ShortestRound = 2;
export const LongestSong = 600;
/** So that a part cut out of a song does not begin or end with a click. */
const Edge = 0.005;

export function readWav(bytes: Uint8Array): Samples {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), name = (at: number) => String.fromCharCode(...bytes.subarray(at, at + 4));
  const no = () => new Error("This is not a WAV of 16 bits with two sides.");
  if (bytes.length < 44 || name(0) !== "RIFF" || name(8) !== "WAVE") throw no();
  let rate = 0;
  for (let at = 12; at + 8 <= bytes.length; ) {
    const size = v.getUint32(at + 4, true), from = at + 8;
    if (name(at) === "fmt ") {
      // 0xfffe: the same samples with a longer head.
      if (![1, 0xfffe].includes(v.getUint16(from, true)) || v.getUint16(from + 2, true) !== 2 || v.getUint16(from + 14, true) !== 16) throw no();
      rate = v.getUint32(from + 4, true);
    } else if (name(at) === "data" && rate) {
      const n = Math.floor(Math.min(size, bytes.length - from) / 4) * 2, data = new Int16Array(n);
      for (let i = 0; i < n; i++) data[i] = v.getInt16(from + i * 2, true);
      return { rate, data };
    }
    at = from + size + (size % 2);
  }
  throw no();
}

export function writeWav({ rate, data }: Samples): Uint8Array {
  const bytes = new Uint8Array(44 + data.length * 2), v = new DataView(bytes.buffer);
  const name = (at: number, text: string) => [...text].forEach((c, i) => (bytes[at + i] = c.charCodeAt(0)));
  name(0, "RIFF"), v.setUint32(4, bytes.length - 8, true), name(8, "WAVEfmt "), v.setUint32(16, 16, true);
  v.setUint16(20, 1, true), v.setUint16(22, 2, true), v.setUint32(24, rate, true), v.setUint32(28, rate * 4, true), v.setUint16(32, 4, true), v.setUint16(34, 16, true);
  name(36, "data"), v.setUint32(40, data.length * 2, true);
  for (let i = 0; i < data.length; i++) v.setInt16(44 + i * 2, data[i]!, true);
  return bytes;
}

/** After how many seconds the song starts again. Its end still sounds under the new start then, for as long as the join. */
export const roundOf = (s: Pick<StartupSong, "from" | "to" | "join">): number => Math.round((s.to - s.from - s.join) * 1000) / 1000;

/** The part that plays, at its strength, coming up at its start and going down at its end for as long as the join. */
export function songPart({ rate, data }: Samples, s: Pick<StartupSong, "from" | "to" | "join" | "strength">): Samples {
  const first = Math.round(s.from * rate), n = Math.max(0, Math.min(Math.round(s.to * rate), data.length / 2) - first), out = new Int16Array(n * 2);
  const join = Math.max(Edge, s.join) * rate;
  for (let i = 0; i < n; i++) {
    // Both together are as loud as one of them alone.
    const k = Math.min(1, (i + 0.5) / join, (n - i - 0.5) / join), gain = s.strength * (k < 1 ? Math.sin((k * Math.PI) / 2) : 1);
    for (const side of [0, 1]) out[i * 2 + side] = Math.round(data[(first + i) * 2 + side]! * gain);
  }
  return { rate, data: out };
}

/** How large it is in the mod, in MB. */
export const songSize = (s: Pick<StartupSong, "from" | "to">): number => ((s.to - s.from) * SongRate * 4) / 1e6;

const float = (n: number): string => (Number.isInteger(n) ? `${n}.0` : String(n));

/**
 * The script. `own` is the mod's folder in the game; `sound` the sound's name in the mod's list of REDmod sounds.
 * No game file is replaced. The game's own song is ended by its own stop, and ours plays round after round.
 */
export function songScript(own: string, sound: string, song: StartupSong): string {
  const module = `EdgeStartup.${/^\d/.test(own) ? `m_${own}` : own}_music`;
  return `// The main menu's music, written by REDcode's Startup Editor. Apply writes it again.
module ${module}

public class MenuSong extends ScriptableSystem {
  private let playing: Bool;
  private let turn: Int32;

  public final static func Get(game: GameInstance) -> ref<MenuSong> {
    return GameInstance.GetScriptableSystemsContainer(game).Get(n"${module}.MenuSong") as MenuSong;
  }

  public final func IsPlaying() -> Bool {
    return this.playing;
  }

  public final func Begin() -> Void {
    this.Hush();
    if this.playing {
      return;
    };
    this.playing = true;
    this.turn += 1;
    this.Round(this.turn);
    // The game may start its own after ours.
    this.After(1.0, 0);
    this.After(3.0, 0);
  }

  public final func End() -> Void {
    this.playing = false;
    this.turn += 1;
    GameInstance.GetAudioSystem(this.GetGameInstance()).Stop(n"${sound}");
  }

  public final func Tick(turn: Int32) -> Void {
    if !this.playing {
      return;
    };
    if turn == 0 {
      this.Hush();
    } else {
      this.Round(turn);
    };
  }

  // The game's song, and a looping sound that the menu has beside it.
  private final func Hush() -> Void {
    GameInstance.GetAudioSystem(this.GetGameInstance()).Play(n"mus_game_menus_03_STOP");
    GameInstance.GetAudioSystem(this.GetGameInstance()).Play(n"ui_main_menu_loop_stop");
  }

  private final func Round(turn: Int32) -> Void {
    if turn != this.turn {
      return;
    };
    GameInstance.GetAudioSystem(this.GetGameInstance()).Play(n"${sound}");
    this.After(${float(roundOf(song))}, turn);
  }

  private final func After(seconds: Float, turn: Int32) -> Void {
    let next: ref<MenuSongTick> = new MenuSongTick();
    next.song = this;
    next.turn = turn;
    GameInstance.GetDelaySystem(this.GetGameInstance()).DelayCallback(next, seconds, false);
  }

  private func OnDetach() -> Void {
    this.End();
  }
}

public class MenuSongTick extends DelayCallback {
  public let song: wref<MenuSong>;
  public let turn: Int32;

  public func Call() -> Void {
    if IsDefined(this.song) {
      this.song.Tick(this.turn);
    };
  }
}

@wrapMethod(SingleplayerMenuGameController)
protected cb func OnInitialize() -> Bool {
  let done: Bool = wrappedMethod();
  let song: ref<MenuSong> = MenuSong.Get(this.GetPlayerControlledObject().GetGame());
  if IsDefined(song) {
    song.Begin();
  };
  return done;
}

// Making a new V has music of its own, on the same player as the menu's: ours ends there and the game's starts again.
@wrapMethod(CharacterCreationBackstorySelectionMenu)
protected cb func OnIntroComplete(anim: ref<inkAnimProxy>) -> Bool {
  let game: GameInstance = this.GetPlayerControlledObject().GetGame();
  let song: ref<MenuSong> = MenuSong.Get(game);
  if IsDefined(song) && song.IsPlaying() {
    song.End();
    GameInstance.GetAudioSystem(game).Play(n"mus_game_menus_00_title_screen_START");
  };
  return wrappedMethod(anim);
}
`;
}
