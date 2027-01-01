// SU3 of docs/design/startup-editor.md: a song of our own in the main menu, by script, with no game file replaced. A test,
// not a mod: it is taken out of the game after the run. A line at the top left says what it did.
// The song is a REDmod sound (mods/EDGE Menu Music Test), so the game has to be started with its REDmods.
// It asks: does our sound play here, does the game's own song stop, does ours go on through Settings and Load Game, does it
// loop, and does it end when a game loads.

module EdgeMenuMusic

public class EdgeMenuSong extends ScriptableSystem {
  public let playing: Bool;
  public let rounds: Int32;
  public let ticks: Int32;
  public let opened: Int32;
  private let turn: Int32;

  // The song holds a gap at its end, so a round is exactly as long as the file.
  public final static func Length() -> Float = 12.0

  public final static func Get(game: GameInstance) -> ref<EdgeMenuSong> {
    return GameInstance.GetScriptableSystemsContainer(game).Get(n"EdgeMenuMusic.EdgeMenuSong") as EdgeMenuSong;
  }

  public final func Begin() -> Void {
    this.opened += 1;
    this.Hush();
    if this.playing {
      return;
    };
    this.playing = true;
    this.turn += 1;
    this.Round(this.turn);
    this.After(1.0, 0);
    this.After(3.0, 0);
  }

  public final func End() -> Void {
    this.playing = false;
    this.turn += 1;
    GameInstance.GetAudioSystem(this.GetGameInstance()).Stop(n"edge_menu_music");
  }

  // The game's own song, and a hum of the menu's that is a sound of its own beside it. Their start may come later than ours.
  public final func Hush() -> Void {
    GameInstance.GetAudioSystem(this.GetGameInstance()).Play(n"mus_game_menus_03_STOP");
    GameInstance.GetAudioSystem(this.GetGameInstance()).Play(n"ui_main_menu_loop_stop");
  }

  public final func Round(turn: Int32) -> Void {
    if !this.playing || turn != this.turn {
      return;
    };
    this.rounds += 1;
    GameInstance.GetAudioSystem(this.GetGameInstance()).Play(n"edge_menu_music");
    this.After(EdgeMenuSong.Length(), turn);
  }

  public final func Tick(turn: Int32) -> Void {
    this.ticks += 1;
    if turn == 0 {
      if this.playing {
        this.Hush();
      };
      return;
    };
    this.Round(turn);
  }

  private final func After(seconds: Float, turn: Int32) -> Void {
    let next: ref<EdgeMenuSongTick> = new EdgeMenuSongTick();
    next.song = this;
    next.turn = turn;
    GameInstance.GetDelaySystem(this.GetGameInstance()).DelayCallback(next, seconds, false);
  }

  private func OnDetach() -> Void {
    this.End();
  }
}

public class EdgeMenuSongTick extends DelayCallback {
  public let song: wref<EdgeMenuSong>;
  public let turn: Int32;

  public func Call() -> Void {
    if IsDefined(this.song) {
      this.song.Tick(this.turn);
    };
  }
}

@addField(SingleplayerMenuGameController)
private let m_edgeSongLine: wref<inkText>;

@addMethod(SingleplayerMenuGameController)
protected cb func OnEdgeSongLine(proxy: ref<inkAnimProxy>) -> Bool {
  let song: ref<EdgeMenuSong> = EdgeMenuSong.Get(this.GetPlayerControlledObject().GetGame());
  if IsDefined(song) {
    this.m_edgeSongLine.SetText(s"EDGE MENU MUSIC   playing: \(song.playing)   rounds: \(song.rounds)   ticks: \(song.ticks)   menu opened: \(song.opened)");
  } else {
    this.m_edgeSongLine.SetText("EDGE MENU MUSIC   no system here");
  };
}

@wrapMethod(SingleplayerMenuGameController)
protected cb func OnInitialize() -> Bool {
  let done: Bool = wrappedMethod();
  let game: GameInstance = this.GetPlayerControlledObject().GetGame();
  let song: ref<EdgeMenuSong> = EdgeMenuSong.Get(game);
  if IsDefined(song) {
    song.Begin();
  } else {
    // The next best: once, with no loop.
    GameInstance.GetAudioSystem(game).Play(n"mus_game_menus_03_STOP");
    GameInstance.GetAudioSystem(game).Play(n"ui_main_menu_loop_stop");
    GameInstance.GetAudioSystem(game).Play(n"edge_menu_music");
  };
  let line: ref<inkText> = new inkText();
  line.SetName(n"edge_menu_music");
  line.SetFontFamily("base\\gameplay\\gui\\fonts\\raj\\raj.inkfontfamily");
  line.SetFontSize(44);
  line.SetFitToContent(true);
  line.SetMargin(inkMargin(1700.0, 120.0, 0.0, 0.0));
  line.SetTintColor(HDRColor(1.0, 1.0, 1.0, 1.0));
  line.SetText("EDGE MENU MUSIC");
  line.Reparent(this.GetRootCompoundWidget());
  this.m_edgeSongLine = line;
  // An animation that changes nothing, to write the line again each half second.
  let still: ref<inkAnimTransparency> = new inkAnimTransparency();
  still.SetStartTransparency(1.0);
  still.SetEndTransparency(1.0);
  still.SetDuration(0.5);
  let each: ref<inkAnimDef> = new inkAnimDef();
  each.AddInterpolator(still);
  let options: inkAnimOptions;
  options.loopType = inkanimLoopType.Cycle;
  options.loopInfinite = true;
  let proxy: ref<inkAnimProxy> = line.PlayAnimationWithOptions(each, options);
  proxy.RegisterToCallback(inkanimEventType.OnEndLoop, this, n"OnEdgeSongLine");
  return done;
}

// Making a new V has music of its own, on the same player as the menu's: ours ends and the game's starts again.
@wrapMethod(CharacterCreationBackstorySelectionMenu)
protected cb func OnIntroComplete(anim: ref<inkAnimProxy>) -> Bool {
  let game: GameInstance = this.GetPlayerControlledObject().GetGame();
  let song: ref<EdgeMenuSong> = EdgeMenuSong.Get(game);
  if IsDefined(song) && song.playing {
    song.End();
    GameInstance.GetAudioSystem(game).Play(n"mus_game_menus_00_title_screen_START");
  };
  return wrappedMethod(anim);
}
