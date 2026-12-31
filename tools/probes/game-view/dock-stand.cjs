// A stand-in window for dock-check.mjs, run by Electron, far off the screens and never taking the focus.
// Roles: owner (a "VS Code" window with a page titled like the game's tab), other (a second one) and game (framed).
// Commands come as lines in a file: {"title": "..."} sets the page's title, {"front": true} raises the window, {"size": [w, h]}, {"quit": true}.
const { app, BrowserWindow } = require("electron");
const fs = require("node:fs");
const [role, control, title] = process.argv.slice(-3);
app.commandLine.appendSwitch("force-renderer-accessibility");
app.commandLine.appendSwitch("disable-features", "CalculateNativeWinOcclusion");
app.whenReady().then(() => {
  const make = (name, page, x, width, height) => {
    const w = new BrowserWindow({ x, y: -9000, width, height, title: name, show: false, skipTaskbar: true });
    w.on("page-title-updated", (e) => e.preventDefault());
    void w.loadURL("data:text/html," + encodeURIComponent(`<title>${page}</title><body>${page}</body>`));
    w.setPosition(x, -9000);
    w.showInactive();
    return w;
  };
  const w = role === "game" ? [make("stand-in game", "game", -7000, 420, 320)] : [make("stand-in code 1", title, -9000, 1000, 700), make("stand-in code 2", "nothing", -11000, 900, 700)];
  if (w[1]) w[0].moveTop();
  setTimeout(() => console.log(JSON.stringify({ ready: process.pid })), 1200);
  let done = 0;
  setInterval(() => {
    const lines = fs.readFileSync(control, "utf8").split("\n").filter(Boolean);
    for (; done < lines.length; done++) {
      const m = JSON.parse(lines[done]);
      const at = w[m.window ?? 0];
      if (m.title) void at.webContents.executeJavaScript(`document.title = ${JSON.stringify(m.title)}`);
      if (m.front) at.moveTop();
      if (m.move) at.setPosition(...m.move);
      if (m.size) at.setContentSize(...m.size);
      if (m.quit) app.exit(0);
    }
  }, 50);
});
