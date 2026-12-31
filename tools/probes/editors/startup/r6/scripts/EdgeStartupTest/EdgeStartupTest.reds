// SU0 of docs/design/startup-editor.md: a video of our own path behind the main menu, by script, with no game file
// replaced. A test, not a mod: it is taken out of the game after the run. A line at the top left says what it did.
// The game lays the loading screen of the newest save over its own menu video, in the canvas "backgroundContainer", so that
// one is hidden too (the first run on 2026-12-31 hid only the video, and the loading screen covered ours).

module EdgeStartupTest

@addMethod(SingleplayerMenuGameController)
private final func EdgeStartupFind(from: ref<inkCompoundWidget>, name: CName) -> ref<inkWidget> {
  let i: Int32 = 0;
  while i < from.GetNumChildren() {
    let child: ref<inkWidget> = from.GetWidgetByIndex(i);
    if Equals(child.GetName(), name) {
      return child;
    };
    let inner: ref<inkCompoundWidget> = child as inkCompoundWidget;
    if IsDefined(inner) {
      let found: ref<inkWidget> = this.EdgeStartupFind(inner, name);
      if IsDefined(found) {
        return found;
      };
    };
    i += 1;
  };
  return null;
}

@wrapMethod(SingleplayerMenuGameController)
protected cb func OnInitialize() -> Bool {
  let done: Bool = wrappedMethod();
  let root: ref<inkCompoundWidget> = this.GetRootCompoundWidget();
  let old: ref<inkWidget> = this.EdgeStartupFind(root, n"bganim");
  let cover: ref<inkWidget> = this.EdgeStartupFind(root, n"backgroundContainer");
  let path: ResRef = r"edge\\startup_test\\menu.bk2";
  let there: Bool = GameInstance.GetResourceDepot().ResourceExists(path);
  if IsDefined(old) {
    old.SetVisible(false);
    if IsDefined(cover) {
      cover.SetVisible(false);
    };
    let video: ref<inkVideo> = new inkVideo();
    video.SetName(n"edge_menu_video");
    video.SetSize(Vector2(3840.0, 2160.0));
    video.SetAnchor(inkEAnchor.Centered);
    video.SetAnchorPoint(Vector2(0.5, 0.5));
    video.SetOpacity(1.0);
    video.SetVideoPath(path);
    video.SetLoop(true);
    let parent: ref<inkCompoundWidget> = old.GetParentWidget() as inkCompoundWidget;
    video.Reparent(parent, 0);
    video.Play();
  };
  let line: ref<inkText> = new inkText();
  line.SetName(n"edge_startup_test");
  line.SetFontFamily("base\\gameplay\\gui\\fonts\\raj\\raj.inkfontfamily");
  line.SetFontSize(44);
  line.SetFitToContent(true);
  line.SetMargin(inkMargin(1700.0, 60.0, 0.0, 0.0));
  line.SetTintColor(HDRColor(1.0, 1.0, 1.0, 1.0));
  line.SetText("EDGE STARTUP TEST   video file found: " + BoolToString(there) + "   the game's video found: " + BoolToString(IsDefined(old)) + "   its cover found: " + BoolToString(IsDefined(cover)));
  line.Reparent(root);
  return done;
}
