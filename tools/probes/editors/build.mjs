// SU0, TH0 and AD0 (docs/design/startup-editor.md, theme-editor.md, ad-editor.md): makes the test mods in a new folder.
//   node tools/probes/editors/build.mjs <new folder outside the repo> [a word in the mods' names]
// Writes fifteen mods, each a folder and a zip to add in EDGEdeck:
//   EDGE Startup Test         the start videos emptied, our own video behind the main menu by script, other menu music
//   EDGE Startup Test Team    a team's own start: a card, a video and a notice of ours in place of the game's
//   EDGE Startup Test Menu    our own video behind the main menu by script and nothing else, to go with the team's start
//   EDGE Menu Video Test      the same as the Startup Editor writes it: its own script, at 70 percent, whole inside the screen
//   EDGE Menu Music Test      a song of our own in the main menu, by script and a REDmod sound (SU-9); with any of the others
//   EDGE Menu Song Test       the same as the Startup Editor writes it (SU-13): rounds of 10 s of a 12 s song, each fading into the next; not with
//                             EDGE Menu Music Test
//   EDGE Menu Look Test       a panel, a logo and a menu video of our own, by the Startup Editor's own Apply (SU-14)
//   EDGE Menu Bare Test       the menu with no panel and no logo, by the same (SU-15)
//   EDGE Startup Test Key     a script that tries to pass "press any key"
//   EDGE Theme Test           the game's reds changed by a copy of its list, the blues by script, F9 for a theme of our own, a new menu
//                             background, a pixel font by script and wide headers by replacing a font file
//   EDGE Theme Colors Test    a whole theme as the Theme Editor writes it (TH-5): Violet's colors, red pictures and background; not with EDGE Theme Test
//   EDGE Theme Fonts Test     fonts as the Theme Editor writes them (TH-6): Comic Sans for Main, a game font of the .otf kind for Code and at another
//                             size, Headings larger; goes with EDGE Theme Colors Test, not with EDGE Theme Test
//   EDGE Theme Try Test       nothing to see by itself; beside it three archives of the same name to swap in while the game runs (TH-9),
//                             each with the game's list of colors changed and two themes of our own in it; not with the two above
//   EDGE Theme Try 2 Test     TH-9's second run: three themes of our own known from the start, two of them in an archive of their own
//                             with two others of the same name beside it to swap in; not with any other theme test
//   EDGE Ad Test              a new ad in most districts (the first run had it alone in Kabuki); two of the game's ads replaced, one at its
//                             own paths and one by TweakXL, which is how the Ad Editor's Instead of does it, both alone in Kabuki;
//                             Little China shows three moving ads of the game only, to compare with the Ad Editor's
//   EDGE Ad Screen Test       three screens of Little China that show only the ad of EDGE Ad Test, which has to be on too
// EDGE Startup Test is never on together with Team (they change the same file) or with Menu (the same script), and only
// one of Menu, EDGE Menu Video Test, EDGE Menu Look Test and EDGE Menu Bare Test at a time (all change the menu).
// The ads and the start are written by REDcode's own code (src/ads.ts, src/startup.ts, src/inkWrite.ts). The game's folder is only read
// (REDCODE_GAME_PATH); REDbridge is REDBRIDGE_EXE. Nothing here is committed or released: three mods hold copies of
// files that are not ours (a video, a song, fonts) for this PC's test only.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../../..");
const need = createRequire(path.join(repo, "extensions/redcode/package.json"));
const game = process.env.REDCODE_GAME_PATH;
const out = path.resolve(process.argv[2] ?? "");
if (!process.argv[2] || fs.existsSync(out)) throw new Error("Give a new folder for the output");
if (!game || !process.env.REDBRIDGE_EXE) throw new Error("Set REDCODE_GAME_PATH and REDBRIDGE_EXE");
fs.mkdirSync(out, { recursive: true });

need("esbuild").buildSync({ entryPoints: [path.join(repo, "extensions/redcode/src/ads.ts"), path.join(repo, "extensions/redcode/src/adScreens.ts"), path.join(repo, "extensions/redcode/src/inkWrite.ts"), path.join(repo, "extensions/redcode/src/startup.ts"), path.join(repo, "extensions/redcode/src/startupMenu.ts"), path.join(repo, "extensions/redcode/src/song.ts"), path.join(repo, "extensions/redcode/src/bink.ts")], outdir: path.join(out, "code"), bundle: true, format: "cjs", platform: "node" });
const load = createRequire(path.join(out, "code", "x.js"));
const ads = load("./ads.js"), screens = load("./adScreens.js"), ink = load("./inkWrite.js"), startup = load("./startup.js"), menus = load("./startupMenu.js"), songs = load("./song.js"), bink = load("./bink.js");
const { PNG } = need("pngjs");
const { BridgeClient } = load(path.join(repo, "extensions/redcode/dist/bridgeClient.js"));
const bridge = new BridgeClient({ exe: process.env.REDBRIDGE_EXE, gamePath: game });
bridge.start();
// Only the mods whose names hold this word, to build one again without the videos.
const only = process.argv[3] ?? "";

const tar = path.join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe");
const file = (...p) => {
  const f = path.join(...p);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  return f;
};
const win = (p) => p.replace(/\\/g, "/");
/** A mod: its files under r6 as they are, its archive from `fill`, and a zip. */
async function mod(name, from, fill, more) {
  const dir = path.join(out, name), work = path.join(out, "work", name);
  if (!name.includes(only)) return dir;
  fs.mkdirSync(dir, { recursive: true });
  if (from) fs.cpSync(path.join(here, from), dir, { recursive: true });
  more?.(dir);
  if (fill) {
    const archive = path.join(work, "archive"), raw = path.join(work, "raw");
    for (const d of [archive, raw]) fs.mkdirSync(d, { recursive: true });
    await fill({
      dir,
      archive,
      write: (p, json) => bridge.fromJson(file(archive, win(p)), { json }),
      copy: async (from, to) => {
        await bridge.extract(from, file(archive, win(to)));
        return path.join(archive, win(to));
      },
      picture: async (p, w, h, draw) => {
        const png = new PNG({ width: w, height: h });
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) png.data.set(draw(x / w, y / h).map((n) => Math.round(Math.max(0, Math.min(1, n)) * 255)), (y * w + x) * 4);
        const f = file(raw, win(p).replace(/\.xbm$/, ".png"));
        fs.writeFileSync(f, PNG.sync.write(png));
        await bridge.importFile(f, raw, archive, false, undefined, { group: "TEXG_Generic_UI", compression: "TCM_QualityColor", rawFormat: "TRF_TrueColor", isGamma: true, hasMipchain: false, isStreamable: false });
      },
    });
    if (fs.readdirSync(archive).length) {
      const packed = path.join(dir, "archive/pc/mod");
      fs.mkdirSync(packed, { recursive: true });
      await bridge.pack(archive, packed, name.replace(/ /g, "_").toLowerCase());
      const info = await bridge.openMod(path.join(packed, `${name.replace(/ /g, "_").toLowerCase()}.archive`));
      console.log(`${name}: ${info.files?.length ?? info.items?.length ?? "?"} files in its archive`);
    } else console.log(`${name}: no archive`);
  }
  const zip = spawnSync(tar, ["-a", "-c", "-f", path.join(out, `${name}.zip`), ...fs.readdirSync(dir)], { cwd: dir, encoding: "utf8" });
  if (zip.status) throw new Error(zip.stderr);
  return dir;
}

const Gui = "base\\gameplay\\gui\\fullscreen\\", Movies = "base\\movies\\fullscreen\\";
const mods = [];

mods.push(
  await mod("EDGE Startup Test", "startup", async (m) => {
    const p = `${Gui}splash_screen_loading\\splash_screen_loading_animations.inkanim`;
    const doc = JSON.parse((await bridge.toJson(p)).json);
    for (const s of doc.Data.RootChunk.sequences) {
      if (!["logo_train", "logo_train_long", "loc_message", "game_intro"].includes(s.Data.name.$value)) continue;
      s.Data.definitions = [];
      s.Data.targets = [];
    }
    await m.write(p, JSON.stringify(doc));
    // Any other video of the game's own stands in for the modder's, under a path of ours.
    await m.copy(`${Movies}common\\intro_after_splash_screens.bk2`, "edge\\startup_test\\menu.bk2");
    // The five pieces the main menu plays, all as one other song from the same bank.
    for (const n of [1040680541, 749435057, 460511222, 117878362, 51955112]) await m.copy("base\\sound\\soundbanks\\media\\706265378.wem", `base\\sound\\soundbanks\\media\\${n}.wem`);
  }),
);
// The team's start, by the Startup Editor's own code: a card, a video, a notice.
const words = (id, text, y, size, more) => ({ id, name: id, kind: "text", text, size, font: "base\\gameplay\\gui\\fonts\\orbitron\\orbitron.inkfontfamily", style: "Medium", align: "Center", color: [1, 1, 1], opacity: 1, start: 0, end: 5, fadeIn: 0.5, fadeOut: 0.5, clips: [], place: { x: 512, y, w: 900, h: size * 1.4, turn: 0 }, ...more });
const card = (background, layers) => ({ version: 1, name: "card", length: 5, loop: 0, shape: "16x9", shapes: ["16x9"], background, light: [1, 1, 1], layers });
mods.push(
  await mod("EDGE Startup Test Team", undefined, async (m) => {
    const folder = `${Gui}splash_screen_loading\\`, own = "edge\\startup_team\\clip.bk2";
    const head = fs.readFileSync(await m.copy("base\\movies\\misc\\main_menu_splash_screen-solid.bk2", own)).subarray(0, 44), info = bink.binkInfo(head);
    console.log(`the team's video: ${info.width}x${info.height}, ${info.length.toFixed(1)} s, ${info.version}`);
    const first = card([0.05, 0.1, 0.35], [words("a", "TEAM CARD ONE", 240, 80, { color: [1, 0.9, 0.2], clips: [{ id: "s", kind: "slide", start: 0, end: 2, from: [-0.5, 0], to: [0, 0], ease: "out" }] }), words("b", "A MOD BY THE EDGE TEST TEAM", 360, 36)]);
    const notice = card([0.35, 0.05, 0.05], [words("a", "OUR OWN NOTICE", 240, 80), words("b", "IN PLACE OF THE GAME'S WARNING", 360, 36)]);
    const pictures = { atlas: "", part: (f) => f }, skip = (part) => ({ kind: "game", part, skip: true });
    const rows = [{ kind: "card", id: "team", name: "Team", card: first, pictures }, skip("logos"), { kind: "video", id: "clip", name: "Clip", video: own, length: Math.min(info.length, 8) }, skip("warning"), { kind: "card", id: "notice", name: "Notice", card: notice, pictures }, skip("trailer")];
    const json = async (p) => (await bridge.toJson(p)).json;
    const made = startup.startFiles(rows, { widget: await json(`${folder}splash_screen_loading.inkwidget`), anim: await json(`${folder}splash_screen_loading_animations.inkanim`) });
    await m.write(`${folder}splash_screen_loading.inkwidget`, made.widget);
    await m.write(`${folder}splash_screen_loading_animations.inkanim`, made.anim);
  }),
);
mods.push(await mod("EDGE Startup Test Menu", "startup", (m) => m.copy(`${Movies}common\\intro_after_splash_screens.bk2`, "edge\\startup_test\\menu.bk2")));
mods.push(
  await mod("EDGE Menu Video Test", undefined, async (m) => {
    const own = "edge_menu_video", video = `${own}\\startup\\trailer.bk2`;
    const info = bink.binkInfo(fs.readFileSync(await m.copy(`${Movies}common\\intro_after_splash_screens.bk2`, video)).subarray(0, 44));
    // Said to be 4:3, so that Fit leaves black at both sides.
    fs.writeFileSync(file(m.dir, "r6/scripts", own, "startup_menu.reds"), menus.menuScript(own, { video, atlas: "", part: () => "" }, { menu: { id: "trailer", name: "Trailer", length: info.length, w: 1440, h: 1080, strength: 0.7, fit: true } }));
  }),
);
/** The menu as the Startup Editor's own Apply writes it, with its build in dist: the archive's files and the script's. */
async function menuMod(m, name, fill) {
  const dist = (f) => path.join(repo, "extensions/redcode/dist", f), starts = load(dist("startupProject.js")), { paintAside } = load(dist("themePaint.js")), project = fs.mkdtempSync(path.join(out, "work", "menu-"));
  fs.mkdirSync(path.join(project, "source", "archive"), { recursive: true });
  const setup = { ...starts.emptySetup(), rows: starts.firstRows().map((r) => ({ ...r, skip: false })), ...(await fill(project, starts)) };
  const done = await starts.applyStartup({ bridge, cache: path.join(project, "cache"), paint: (job) => paintAside(dist("themePaint.js"), job) }, project, name, setup);
  fs.cpSync(path.join(project, "source", "archive"), m.archive, { recursive: true });
  fs.cpSync(path.join(project, "source", "resources"), m.dir, { recursive: true });
  console.log(`  ${done.made.map((x) => x.path).join(", ")}`);
}
/** A picture of ours in the project, and where the editor puts it first. */
function menuPart(project, part, w, h, draw) {
  const png = new PNG({ width: w, height: h });
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) png.data.set(draw(x / w, y / h).map((n) => Math.round(Math.max(0, Math.min(1, n)) * 255)), (y * w + x) * 4);
  fs.writeFileSync(file(project, "source/raw/startup", `${part}.png`), PNG.sync.write(png));
  return { kind: "picture", file: `${part}.png`, name: `${part}.png`, w, h, ...menus.partPlace(part, w, h) };
}
mods.push(
  await mod("EDGE Menu Look Test", undefined, (m) =>
    menuMod(m, "EDGE Menu Look Test", async (project, starts) => {
      const clip = starts.videoFile(project, "trailer");
      await bridge.extract(`${Movies}common\\intro_after_splash_screens.bk2`, file(clip));
      const info = bink.binkInfo(fs.readFileSync(clip).subarray(0, 44));
      return {
        menu: { id: "trailer", name: "Trailer", length: info.length, w: info.width, h: info.height, strength: 0.7 },
        // Blue with a cyan edge at the left, see-through towards the right.
        panel: menuPart(project, "panel", 700, 1200, (x, y) => (x < 0.02 ? [0, 0.9, 1, 1] : [0.03, 0.15 + 0.2 * y, 0.3 + 0.25 * y, Math.min(1, (1 - x) * 3)])),
        // An orange arrow to the right over a white line, nothing behind them.
        logo: menuPart(project, "logo", 1180, 420, (x, y) => (y > 0.9 ? [1, 1, 1, 1] : y < 0.8 && x < 0.9 && Math.abs(y - 0.4) < 0.4 * (1 - x / 0.9) ? [1, 0.55, 0, 1] : [0, 0, 0, 0])),
      };
    }),
  ),
);
mods.push(await mod("EDGE Menu Bare Test", undefined, (m) => menuMod(m, "EDGE Menu Bare Test", async () => ({ panel: { kind: "none" }, logo: { kind: "none" } }))));
/** The test's song, twelve seconds: four short high notes, one a second, then a low one of three seconds, then nothing. */
function song() {
  const rate = 48000, wav = Buffer.alloc(44 + 12 * rate * 4), notes = [[0, 0.5, 523.25], [1, 0.5, 659.25], [2, 0.5, 783.99], [3, 0.5, 1046.5], [5, 3, 130.81]];
  wav.write("RIFF", 0), wav.writeUInt32LE(wav.length - 8, 4), wav.write("WAVEfmt ", 8), wav.writeUInt32LE(16, 16), wav.writeUInt16LE(1, 20), wav.writeUInt16LE(2, 22);
  wav.writeUInt32LE(rate, 24), wav.writeUInt32LE(rate * 4, 28), wav.writeUInt16LE(4, 32), wav.writeUInt16LE(16, 34), wav.write("data", 36), wav.writeUInt32LE(wav.length - 44, 40);
  for (const [from, long, pitch] of notes)
    for (let i = 0; i < long * rate; i++) {
      const t = i / rate, edge = Math.min(1, t / 0.01, (long - t) / 0.05), v = Math.round(edge * 0.35 * 32767 * (Math.sin(2 * Math.PI * pitch * t) + 0.3 * Math.sin(4 * Math.PI * pitch * t)) / 1.3);
      for (const side of [0, 2]) wav.writeInt16LE(v, 44 + Math.round(from * rate + i) * 4 + side);
    }
  return wav;
}
mods.push(
  await mod("EDGE Menu Music Test", "music", undefined, (dir) => {
    const at = (...p) => file(dir, "mods", "EDGE Menu Music Test", ...p);
    fs.writeFileSync(at("info.json"), JSON.stringify({ name: "EDGE Menu Music Test", version: "1.0", description: "A test of REDcode's Startup Editor", customSounds: [{ name: "edge_menu_music", type: "mod_sfx_2d", file: "edge_menu_music.wav", gain: 1, pitch: 0 }] }, null, 2));
    fs.writeFileSync(at("customSounds", "edge_menu_music.wav"), song());
  }),
);
mods.push(
  await mod("EDGE Menu Song Test", undefined, undefined, (dir) => {
    // A steady low tone, so that a gap or a bump where the rounds meet would be heard, and a high note at the start of each.
    const rate = 48000, name = "EDGE Menu Song Test", own = "edge_menu_song_test", data = new Int16Array(12 * rate * 2);
    for (let i = 0; i < data.length / 2; i++) {
      const t = i / rate, high = t > 2.5 && t < 3 ? Math.sin((Math.PI * (t - 2.5)) / 0.5) : 0;
      data[i * 2] = data[i * 2 + 1] = Math.round(32767 * (0.2 * Math.sin(2 * Math.PI * 220 * t) + 0.25 * high * Math.sin(2 * Math.PI * 880 * t)));
    }
    const song = { id: "test", name, length: 12, from: 0, to: 12, strength: 1, join: 2 }, sound = `${own}_menu_music`, at = (...p) => file(dir, "mods", name, ...p);
    fs.writeFileSync(at("info.json"), JSON.stringify({ name, version: "1.0", description: "A test of REDcode's Startup Editor", customSounds: [{ name: sound, type: "mod_sfx_2d", file: `${sound}.wav`, gain: 1, pitch: 0 }] }, null, 2));
    fs.writeFileSync(at("customSounds", `${sound}.wav`), songs.writeWav(songs.songPart({ rate, data }, song)));
    fs.writeFileSync(file(dir, "r6/scripts", own, "startup_music.reds"), songs.songScript(own, sound, song));
  }),
);
mods.push(await mod("EDGE Startup Test Key", "startup-key"));

/** Blue at the top left to orange at the bottom right, with a white line every tenth, so stretching and cropping show. */
const background = (x, y) => {
  const t = (x + y) / 2, line = (x * 10) % 1 < 0.01 || (y * 10) % 1 < 0.018 ? 0.35 : 0;
  return [0.05 + 0.75 * t + line, 0.1 + 0.25 * t + line, 0.55 - 0.5 * t + line, 1];
};
const common = "base\\gameplay\\gui\\common\\", mains = (...names) => names.map((x) => `MainColors.${x}`);
const reds = mains("Red", "ActiveRed", "PanelRed"), blues = mains("Blue", "ActiveBlue", "PanelBlue");
/** Gives the named colors of a list one value, in red, green and blue; how many there were. */
const set = (doc, names, [Red, Green, Blue]) => {
  let n = 0;
  for (const s of doc.Data.RootChunk.styles) {
    if (s.styleID.$value !== "MainColors" || s.state.$value !== "Default") continue;
    for (const p of s.properties) if (names.includes(p.propertyPath.$value)) (Object.assign(p.value, { $type: "HDRColor", Value: { $type: "HDRColor", Alpha: 1, Blue, Green, Red } }), n++);
  }
  return n;
};
mods.push(
  await mod("EDGE Theme Test", "theme", async (m) => {
    await m.picture(`${Gui}pause_menu\\tex\\menu_bg_texture.xbm`, 3840, 2160, background);
    await m.picture(`${Gui}pause_menu\\tex\\menu_bg_texture_1080p.xbm`, 1920, 1080, background);
    // The script gives the main font's Medium and Regular this pixel font (Kenney's, CC0, from three.js' examples), and
    // its Semi-Bold, which headers use, is replaced at the game's own path by another font of the game.
    const pixel = path.join(path.dirname(need.resolve("three")), "..", "examples/fonts/ttf/kenpixel.ttf");
    await m.write("edge\\theme_test\\pixel.fnt", ink.fontFile(fs.readFileSync(pixel).toString("base64")));
    await m.copy("base\\gameplay\\gui\\fonts\\orbitron\\orbitron-black.fnt", "base\\gameplay\\gui\\fonts\\raj\\raj-semibold.fnt");
    // The list of colors at the game's own path with its reds violet, and a theme of our own in it that F9 lays over
    // everything: reds orange, blues white. The script changes the blues by itself.
    const second = "edge\\theme_test\\second.inkstyle";
    const list = JSON.parse((await bridge.toJson(`${common}main_colors.inkstyle`)).json), theme = JSON.parse((await bridge.toJson(`${common}themes\\main_colors_johnny.inkstyle`)).json);
    const own = structuredClone(list.Data.RootChunk.themes[0]);
    own.themeID.$value = "EdgeTest";
    own.styleResource.DepotPath.$value = second;
    list.Data.RootChunk.themes.push(own);
    console.log(`violet: ${set(list, reds, [0.75, 0.2, 1.3])} colors; the theme: ${set(theme, reds, [1.3, 0.55, 0])} orange, ${set(theme, blues, [1, 1, 1])} white`);
    await m.write(`${common}main_colors.inkstyle`, JSON.stringify(list));
    await m.write(second, JSON.stringify(theme));
  }),
);

// TH-9, the first question of the Theme Editor's Try in Game: does the running game take a changed list of colors? The mod
// is there before the game starts and changes nothing. The three archives take its place one after the other, as Pack and
// Play does. Each has the game's list with other reds and two themes of our own in it, each theme a file of its own.
if ("EDGE Theme Try Test".includes(only)) {
  const name = "EDGE Theme Try Test", slot = (n) => `edge\\theme_try\\${n}.inkstyle`, johnny = `${common}themes\\main_colors_johnny.inkstyle`;
  mods.push(await mod(name, undefined, (m) => m.copy(johnny, slot("none"))));
  const [list, theme] = [await bridge.toJson(`${common}main_colors.inkstyle`), await bridge.toJson(johnny)].map((x) => x.json);
  const orange = [1.3, 0.55, 0], yellow = [1.2, 1.1, 0.1], lime = [0.5, 1.2, 0.1], blue = [0.1, 0.35, 1.4], white = [1, 1, 1];
  for (const [n, main, slots] of [[1, orange, { A: lime }], [2, orange, { A: lime, B: blue }], [3, yellow, { A: white, B: blue }]]) {
    const work = path.join(out, "work", `try-${n}`), to = path.join(out, `${name} swaps`, String(n)), write = (p, doc) => bridge.fromJson(file(work, win(p)), { json: JSON.stringify(doc) });
    const colors = JSON.parse(list);
    set(colors, reds, main);
    for (const id of ["A", "B"]) {
      const own = structuredClone(colors.Data.RootChunk.themes[0]);
      own.themeID.$value = `EdgeTry${id}`;
      own.styleResource.DepotPath.$value = slot(id.toLowerCase());
      colors.Data.RootChunk.themes.push(own);
    }
    await write(`${common}main_colors.inkstyle`, colors);
    for (const [id, color] of Object.entries(slots)) {
      const own = JSON.parse(theme);
      if (!set(own, reds, color)) throw new Error("The theme has none of the reds");
      await write(slot(id.toLowerCase()), own);
    }
    fs.mkdirSync(to, { recursive: true });
    await bridge.pack(work, to, name.replace(/ /g, "_").toLowerCase());
    console.log(`  swap ${n}: ${fs.readdirSync(to).join(", ")}`);
  }
}

// TH-9 again: its first run showed that a swapped list is not read. Here the list has our themes before the game starts
// (A lime, B blue, C violet), and only the themes' own files are swapped: A after it was on, C before it ever was.
if ("EDGE Theme Try 2 Test".includes(only)) {
  const name = "EDGE Theme Try 2 Test", slot = (n) => `edge\\theme_try\\${n}.inkstyle`, johnny = `${common}themes\\main_colors_johnny.inkstyle`, themes = "edge_theme_try_2_themes";
  const [list, theme] = [await bridge.toJson(`${common}main_colors.inkstyle`), await bridge.toJson(johnny)].map((x) => x.json);
  const lime = [0.5, 1.2, 0.1], blue = [0.1, 0.35, 1.4], violet = [0.75, 0.2, 1.3], white = [1, 1, 1], yellow = [1.2, 1.1, 0.1], orange = [1.3, 0.55, 0];
  const painted = (color) => {
    const own = JSON.parse(theme);
    if (!set(own, reds, color)) throw new Error("The theme has none of the reds");
    return JSON.stringify(own);
  };
  const pack = async (n, to, slots) => {
    const work = path.join(out, "work", `try-2-${n}`);
    for (const [id, color] of Object.entries(slots)) await bridge.fromJson(file(work, win(slot(id))), { json: painted(color) });
    fs.mkdirSync(to, { recursive: true });
    await bridge.pack(work, to, themes);
  };
  mods.push(
    await mod(name, undefined, async (m) => {
      const colors = JSON.parse(list);
      for (const id of ["A", "B", "C"]) {
        const own = structuredClone(colors.Data.RootChunk.themes[0]);
        own.themeID.$value = `EdgeTry${id}`;
        own.styleResource.DepotPath.$value = slot(id.toLowerCase());
        colors.Data.RootChunk.themes.push(own);
      }
      await m.write(`${common}main_colors.inkstyle`, JSON.stringify(colors));
      await m.write(slot("b"), painted(blue));
      await pack("start", path.join(m.dir, "archive/pc/mod"), { a: lime, c: violet });
    }),
  );
  for (const [n, slots] of [[1, { a: white, c: yellow }], [2, { a: orange, c: yellow }]]) await pack(n, path.join(out, `${name} swaps`, String(n)), slots);
  console.log(`  swaps of ${themes}.archive: 1 and 2`);
}

// The ad: a picture, two texts, a box and a gradient, with every kind of move, each at its own time.
const layer = (o) => ({ opacity: 1, start: 0, end: 12, fadeIn: 0, fadeOut: 0, clips: [], color: [1, 1, 1], ...o });
const clip = (kind, start, end, to, more = {}) => ({ id: `${kind}${start}`, kind, start, end, to, ease: "smooth", ...more });
const orbitron = { font: "base\\gameplay\\gui\\fonts\\orbitron\\orbitron.inkfontfamily", style: "Medium", align: "Center" };
const testAd = (title) => ({
  version: 1, name: title, length: 12, loop: 1, shape: "16x9", shapes: ads.AdShapes.map((s) => s.id), background: [0.02, 0.05, 0.12], light: [0.3, 0.9, 1],
  layers: [
    layer({ id: "t", name: "title", kind: "text", text: title, size: 90, ...orbitron, color: [1, 0.95, 0.3], place: { x: 512, y: 110, w: 900, h: 120, turn: 0 }, fadeIn: 1, clips: [clip("slide", 1, 3, [0, 0.55]), clip("slide", 3, 4, [0, 0], { ease: "overshoot" }), clip("grow", 5, 6, [1.2, 1.2]), clip("grow", 6, 7, [1, 1]), clip("light", 7, 10, 1.5, { from: -0.5, angle: 20 })] }),
    layer({ id: "s", name: "second", kind: "text", text: "2077", size: 120, ...orbitron, color: [0.4, 1, 1], place: { x: 820, y: 460, w: 380, h: 150, turn: 0 }, start: 2, end: 11, fadeIn: 1, fadeOut: 1, clips: [clip("glitch", 7, 8, 1), clip("glitch", 8, 9, 0)] }),
    layer({ id: "p", name: "picture", kind: "picture", file: "sun", place: { x: 260, y: 330, w: 340, h: 340, turn: 0 }, clips: [clip("turn", 0, 6, 180, { ease: "linear" }), clip("turn", 6, 9, 90), clip("fade", 9, 9.5, 0.3), clip("fade", 9.5, 10, 1), clip("blur", 3, 4, 1), clip("blur", 4, 5, 0)] }),
    layer({ id: "b", name: "box", kind: "box", color: [1, 0.2, 0.3], place: { x: 640, y: 300, w: 120, h: 120, turn: 0 }, clips: [clip("color", 2, 4, [0.2, 1, 0.4]), clip("slant", 4, 6, [0.4, 0]), clip("slide", 6, 8, [0.2, 0], { ease: "hold" })] }),
    layer({ id: "g", name: "gradient", kind: "gradient", color: [0.05, 0.15, 0.45], to: [0.5, 0.1, 0.4], angle: 90, place: { x: 512, y: 288, w: 1024, h: 576, turn: 0 }, clips: [clip("wipe", 0, 2, 1, { angle: 45, from: 0 })] }),
  ],
});
/** An orange disc with a white dot at its top, so a turn shows which way it goes. */
const sun = (x, y) => {
  const r = Math.hypot(x - 0.5, y - 0.5), dot = Math.hypot(x - 0.5, y - 0.15) < 0.07;
  return r > 0.49 ? [0, 0, 0, 0] : dot ? [1, 1, 1, 1] : [1, 0.55 - 0.4 * r, 0.1, 1];
};
async function writeAd(m, ad, id, library, animations, atlas, names) {
  const pictures = { atlas, part: (f) => f };
  const made = ad.shapes.map((s) => ads.adShape(ad, id, s, pictures));
  if (names) made.forEach((x, i) => (x.item.name = names(ad.shapes[i])));
  await m.write(library, ink.widgetLibrary({ items: made.map((x) => x.item), animations, atlases: [atlas] }));
  await m.write(animations, ink.animLibrary(made.map((x) => x.sequence)));
}
mods.push(
  await mod("EDGE Ad Test", undefined, async (m) => {
    const at = "edge\\ad_test\\", atlas = `${at}ad_test.inkatlas`, sizes = [512, 256, 176], sheets = [`${at}ad_test.xbm`, `${at}ad_test_1080p.xbm`, `${at}ad_test_720p.xbm`];
    for (let i = 0; i < 3; i++) await m.picture(sheets[i], sizes[i], sizes[i], sun);
    await m.write(atlas, ink.atlasFile(sheets, [{ name: "sun", left: 0, top: 0, right: 1, bottom: 1 }]));
    await writeAd(m, testAd("EDGE AD TEST"), "edge_ad_test", `${at}ad_test.inkwidget`, `${at}ad_test.inkanim`, atlas);
    // The game's still Abydos ad, at its own paths and with its own names.
    const abydos = "base\\gameplay\\gui\\world\\adverts\\abydos\\abydos.inkwidget";
    await writeAd(m, testAd("IN PLACE OF ABYDOS"), "abydos", abydos, `${at}abydos.inkanim`, atlas, (s) => `abydos_${s.replace("3_3", "3.3")}`);
    // The game's still Gotchrome ad, by its TweakDB record alone.
    await writeAd(m, testAd("IN PLACE OF GOTCHROME"), "edge_gotchrome", `${at}gotchrome.inkwidget`, `${at}gotchrome.inkanim`, atlas);
    const gotchrome = ads.adTweak({ id: "edge_gotchrome", library: `${at}gotchrome.inkwidget`, shapes: ads.AdShapes.map((s) => s.id), groups: [], instead: [{ id: "Adverts.gotchrome", shapes: ["16x9", "1x1", "4x3", "21x9", "3_3x1"] }] });
    const groups = ads.AdGroups.map((g) => g.id).filter((g) => !["Adverts.Kabuki", "Adverts.LittleChina"].includes(g));
    const tweak = ads.adTweak({ id: "edge_ad_test", library: `${at}ad_test.inkwidget`, shapes: ads.AdShapes.map((s) => s.id), groups });
    fs.writeFileSync(file(m.dir, "r6/tweaks/EdgeAdTest/ad.yaml"), `${tweak}\n${gotchrome}\n# Short lists, so the test needs no luck: the two that ours take the place of, and three moving ads of the game to compare.\nAdverts.Kabuki.advertisements:\n  - Adverts.Abydos\n  - Adverts.gotchrome\nAdverts.LittleChina.advertisements:\n  - Adverts.combatcab_Animated\n  - Adverts.Tiancha_Animated\n  - Adverts.All_Foods_2_Animated\n`);
  }),
);
// One screen of each kind, by the Ad Editor's own code (AD5): a plain one, a device that names its ads itself, a device
// whose template names them. The one beside each stays the game's, to compare.
const Sectors = "base\\worlds\\03_night_city\\_compiled\\default\\";
mods.push(
  await mod("EDGE Ad Screen Test", undefined, async (m) => {
    const call = (method, params) => bridge.request(method, params), at = "edge\\ad_test\\screens", picked = [];
    for (const [sector, entry] of [["exterior_-22_20_0_0", 779], ["exterior_-22_21_0_0", 338], ["exterior_-21_20_0_0", 652]])
      picked.push(...(await screens.readScreens(call, `${Sectors}${sector}.streamingsector`, [entry])).map((s) => s.screen));
    if (picked.length !== 3) throw new Error("A screen of the test is not where it was");
    const files = { sector: `${at}.streamingsector`, block: `${at}.streamingblock`, xl: { path: "archive\\pc\\mod\\edge_ad_screen_test.archive.xl", in: "resources" }, template: (n) => `${at}\\screen_${n}.ent` };
    await screens.makeScreens(call, fs.mkdtempSync(path.join(out, "work", "screens-")), picked, "Adverts.edge_ad_test", files, (place, write) => write(typeof place === "string" ? file(m.archive, win(place)) : file(m.dir, win(place.path))));
    for (const s of picked) console.log(`  ${s.name}, ${s.shape}, at ${s.at.join(", ")}`);
  }),
);
// Written by the editor's own Apply, with its build in dist.
mods.push(
  await mod("EDGE Theme Colors Test", undefined, async (m) => {
    const dist = (f) => load(path.join(repo, "extensions/redcode/dist", f)), themes = dist("themeProject.js"), { Backdrops } = dist("backdrop.js"), { ColorSets } = dist("themeColors.js"), { paintAside } = dist("themePaint.js");
    const project = fs.mkdtempSync(path.join(out, "work", "theme-")), violet = (list) => list.find((x) => x.name === "Violet");
    fs.mkdirSync(path.join(project, "source", "archive"), { recursive: true });
    const tools = { bridge, cache: path.join(project, "cache"), paint: (job) => paintAside(path.join(repo, "extensions/redcode/dist/themePaint.js"), job) };
    const done = await themes.applyTheme(tools, project, themes.withTheme(themes.readTheme(project), { backdrop: violet(Backdrops).backdrop, colors: violet(ColorSets).colors }));
    if (done.made.length < 25) throw new Error(`The theme is only ${done.made.length} files`);
    fs.cpSync(path.join(project, "source", "archive"), m.archive, { recursive: true });
  }),
);
mods.push(
  await mod("EDGE Theme Fonts Test", undefined, async (m) => {
    const dist = (f) => load(path.join(repo, "extensions/redcode/dist", f)), themes = dist("themeProject.js"), { readFont } = dist("fontFile.js"), fonts = dist("themeFonts.js");
    const project = fs.mkdtempSync(path.join(out, "work", "fonts-")), windows = path.join(process.env.SystemRoot ?? "C:\\Windows", "Fonts"), [main, code] = fonts.Families;
    fs.mkdirSync(path.join(project, "source", "archive"), { recursive: true });
    // A game font of the .otf kind stands for a modder's: changed in size, in another family's place.
    const { json } = await bridge.toJson("base\\gameplay\\gui\\fonts\\industry\\industry_demi.fnt"), otf = path.join(project, "industry.otf");
    fs.writeFileSync(otf, Buffer.from(JSON.parse(json).Data.RootChunk.fontBuffer.Bytes, "base64"));
    const usual = await themes.addFont(project, path.join(windows, "comic.ttf")), bold = await themes.addFont(project, path.join(windows, "comicbd.ttf")), own = await themes.addFont(project, otf), read = (p) => readFont(fs.readFileSync(themes.pictureFile(project, p.file)));
    const theme = {
      main: { size: fonts.fittingSize(main, read(usual)), files: fonts.shareOut(main, [usual, bold].map((pick) => ({ pick, font: read(pick) }))) },
      code: { size: 1.2, files: fonts.shareOut(code, [{ pick: own, font: read(own) }]) },
      headings: { size: 1.3, files: {} },
    };
    const done = await themes.applyTheme({ bridge, cache: path.join(project, "cache"), paint: async () => {} }, project, themes.withTheme(themes.readTheme(project), { backdrop: themes.readTheme(project).backdrop, fonts: theme }));
    if (done.made.length !== 12) throw new Error(`The fonts are ${done.made.length} files, not 12`);
    fs.cpSync(path.join(project, "source", "archive"), m.archive, { recursive: true });
  }),
);
await bridge.stopAndWait();

/** The game's own compiler in a box of its own, beside Codeware's scripts, as the mods would be in the game. */
function compile(label, dirs) {
  // Menu holds the same script as EDGE Startup Test, so it is not compiled beside it.
  dirs = dirs.filter((d) => !d.endsWith("Menu") || !fs.existsSync(path.join(out, "EDGE Startup Test")));
  const box = path.join(out, "check", label);
  for (const d of ["engine/tools", "r6/cache", "r6/logs", "r6/scripts"]) fs.mkdirSync(path.join(box, d), { recursive: true });
  for (const f of ["scc.exe", "scc_lib.dll"]) fs.copyFileSync(path.join(game, "engine", "tools", f), path.join(box, "engine", "tools", f));
  const cache = path.join(game, "r6", "cache"), kept = path.join(cache, "final.redscripts.bk");
  fs.copyFileSync(fs.existsSync(kept) ? kept : path.join(cache, "final.redscripts"), path.join(box, "r6", "cache", "final.redscripts"));
  fs.cpSync(path.join(game, "red4ext", "plugins", "Codeware", "Scripts"), path.join(box, "r6", "scripts", "Codeware"), { recursive: true });
  for (const d of dirs) if (fs.existsSync(path.join(d, "r6", "scripts"))) fs.cpSync(path.join(d, "r6", "scripts"), path.join(box, "r6", "scripts"), { recursive: true });
  spawnSync(path.join(box, "engine", "tools", "scc.exe"), ["-compile", path.join(box, "r6", "scripts")], { encoding: "utf8" });
  const log = fs.readFileSync(path.join(box, "r6", "logs", "redscript_rCURRENT.log"), "utf8");
  const good = /Compilation complete/.test(log) && !/\[ERROR/.test(log);
  console.log(`scripts: ${good ? "compile" : "DO NOT COMPILE"}`);
  for (const l of log.split(/\r?\n(?=\[)/).filter((l) => /\[(ERROR|WARN)/.test(l))) console.log(`  ${l.trim()}`);
  return good;
}
process.exit(compile("all", mods) ? 0 : 1);
