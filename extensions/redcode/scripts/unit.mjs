// Unit checks for logic with no VS Code or game needed: Pack and Play's hot swap choice (REDcode issue #11),
// the export cache's game stamp (a game patch empties the cached game files), Add to Library's item
// (REDcode issue #19), the open contract (REDcode issue #22) and the animation view's clips (REDcode issue #21).
//
//   npm run build && npm test
//
// Uses dist/hotSwap.js, dist/exportCache.js, dist/library.js, dist/opens.js and dist/animsGlb.js, which the build writes.
import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as http from "node:http";
import { createRequire } from "node:module";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
/** A font to test with, from the three.js package. */
const kenpixel = fileURLToPath(new URL("../../../node_modules/three/examples/fonts/ttf/kenpixel.ttf", import.meta.url));
const hs = require("../dist/hotSwap.js");
const ec = require("../dist/exportCache.js");
const lib = require("../dist/library.js");

// The slowest checks wait on timers or unpack a program, and none needs another: they run in processes of their own,
// beside the rest. Each process walks the whole file and skips the others' checks; the first counts that all ran.
const Parts = [
  (name) => name.startsWith("bridge install: "),
  (name) => name.startsWith("game tab: ") || name.startsWith("redcode service: "),
];
const part = process.argv[2] === "--part" ? Number(process.argv[3]) : undefined;
if (part === undefined) {
  const run = (n) =>
    new Promise((done) => {
      const child = fork(fileURLToPath(import.meta.url), ["--part", String(n)]);
      let said;
      child.on("message", (m) => (said = m));
      child.on("exit", () => done(said));
    });
  const results = await Promise.all([0, 1, 2].map(run));
  if (results.some((r) => !r)) {
    console.error("FAIL a part of the checks ended before its end");
    process.exit(1);
  }
  const sum = (key) => results.reduce((n, r) => n + r[key], 0);
  const all = results[0].seen;
  const failed = sum("failed");
  const missed = all - sum("passed") - failed;
  console.log(`${sum("passed")} passed${failed ? `, ${failed} failed` : ""}${missed ? `, ${missed} not run` : ""}`);
  process.exit(failed || missed ? 1 : 0);
}

let passed = 0;
let seen = 0;
const failures = [];
async function check(name, fn) {
  seen++;
  const own = Parts.findIndex((is) => is(name));
  if ((own < 0 ? Parts.length : own) !== part) return;
  try {
    await fn();
    passed++;
  } catch (e) {
    failures.push(name);
    console.error(`FAIL ${name}\n  ${e.message.split("\n").join("\n  ")}`);
  }
}

// Beside the checkout, not in the system's temp folder, whose drive may be a slow or busy one (2026-12-24: 1 minute or 5).
const cache = path.join(import.meta.dirname, "../../../node_modules/.cache");
fs.mkdirSync(cache, { recursive: true });
const tmp = fs.mkdtempSync(path.join(cache, "redcode-unit-"));
const write = (rel, content) => {
  const f = path.join(tmp, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, content);
  return f;
};

// ---- REDnode's settings ----

await check("settings: REDnode never ran", () => {
  assert.deepEqual(hs.readRednodeMcp(path.join(tmp, "none", "settings.json")), { installed: false, enabled: false, port: 41820 });
});
await check("settings: switch on, port and token", () => {
  const f = write("a/settings.json", JSON.stringify({ mcp: { enabled: true, port: 41999, token: "abc" } }));
  assert.deepEqual(hs.readRednodeMcp(f), { installed: true, enabled: true, port: 41999, token: "abc" });
});
await check("settings: no mcp section, default port, no token", () => {
  const f = write("b/settings.json", JSON.stringify({ theme: "hud" }));
  assert.deepEqual(hs.readRednodeMcp(f), { installed: true, enabled: false, port: 41820, token: undefined });
});
await check("settings: a bad port falls back to the default", () => {
  const f = write("c/settings.json", JSON.stringify({ mcp: { port: "x", token: "t" } }));
  assert.equal(hs.readRednodeMcp(f).port, 41820);
});
await check("settings: broken JSON counts as not installed", () => {
  const f = write("d/settings.json", "{ not json");
  assert.equal(hs.readRednodeMcp(f).installed, false);
});
await check("settings: the file lives under %APPDATA%\\@rednode\\overlay", () => {
  assert.equal(hs.rednodeSettingsFile("C:\\Users\\x\\AppData\\Roaming"), path.join("C:\\Users\\x\\AppData\\Roaming", "@rednode", "overlay", "settings.json"));
});

// ---- what a swap does not carry ----

await check("loose: tweaks, scripts and .xl not in the game are listed; archives and same files are not", () => {
  const packed = path.join(tmp, "loose", "packed");
  const game = path.join(tmp, "loose", "game");
  write("loose/packed/archive/pc/mod/My.archive", "a");
  write("loose/packed/archive/pc/mod/my.archive.xl", "xl");
  write("loose/packed/r6/tweaks/My/one.yaml", "one");
  write("loose/packed/r6/tweaks/My/two.yaml", "two");
  write("loose/packed/r6/scripts/My/x.reds", "reds");
  write("loose/game/r6/tweaks/My/one.yaml", "one");
  write("loose/game/r6/tweaks/My/two.yaml", "older");
  assert.deepEqual(hs.looseNotInGame(packed, game).sort(), ["archive/pc/mod/my.archive.xl", "r6/scripts/My/x.reds", "r6/tweaks/My/two.yaml"]);
});
await check("loose: nothing to say when the game has them all", () => {
  write("loose2/packed/archive/pc/mod/My.archive", "a");
  write("loose2/packed/r6/tweaks/t.yaml", "t");
  write("loose2/game/r6/tweaks/t.yaml", "t");
  assert.deepEqual(hs.looseNotInGame(path.join(tmp, "loose2", "packed"), path.join(tmp, "loose2", "game")), []);
  assert.equal(hs.looseNote([]), "");
});
await check("loose: the note names what is missing and the restart", () => {
  const files = ["r6/tweaks/a.yaml", "r6/tweaks/b.yaml", "r6/scripts/x.reds", "archive/pc/mod/x.archive.xl", "mods/M/info.json"];
  assert.equal(hs.describeLoose(files), "2 tweaks, 1 script, 1 ArchiveXL file and 1 REDmod file");
  assert.equal(hs.describeLoose(["r6/tweaks/a.yaml"]), "1 tweak");
  const note = hs.looseNote(files);
  assert.match(note, /archives only/);
  assert.match(note, /restart the game/);
});

// ---- what Pack and Play says ----

await check("hint: none without REDnode, the switch when it is off", () => {
  assert.equal(hs.rednodeHint({ installed: false, enabled: false, port: 41820 }), "");
  assert.match(hs.rednodeHint({ installed: true, enabled: false, port: 41820, token: "t" }, { kind: "unreachable", why: "" }), /switch on MCP server/);
  assert.match(hs.rednodeHint({ installed: true, enabled: true, port: 41820, token: "t" }, { kind: "unauthorized" }), /refused REDcode/);
  assert.equal(hs.rednodeHint({ installed: true, enabled: true, port: 41820, token: "t" }, { kind: "unreachable", why: "" }), "");
});
await check("installed: names REDswap without REDnode, the hint or the restart with it", () => {
  assert.match(hs.installedNote({ installed: false, enabled: false, port: 41820 }), /REDnode 0\.41\.0 or later, which brings REDswap/);
  assert.match(hs.installedNote({ installed: true, enabled: false, port: 41820, token: "t" }), /switch on MCP server/);
  assert.match(hs.installedNote({ installed: true, enabled: true, port: 41820, token: "t" }, { kind: "unreachable", why: "" }), /start the game with REDnode/);
  assert.doesNotMatch(hs.installedNote({ installed: false, enabled: false, port: 41820 }), /Red Hot Tools|hot folder/i);
});

// ---- REDnode's reply ----

const rpc = (result) => JSON.stringify({ jsonrpc: "2.0", id: 1, result });
await check("reply: 401 is unauthorized", () => {
  assert.deepEqual(hs.readReply(401, "application/json", '{"error":"A valid token is required"}'), { kind: "unauthorized" });
});
await check("reply: an answer with a sound note", () => {
  const answer = { reloaded: ["C:\\p\\MyMod.archive"], failed: [], via: "redswap", ms: 512, sound: { index: "reloaded", note: "A sound that just played may keep its old version." } };
  const r = hs.readReply(200, "application/json", rpc({ content: [{ type: "text", text: JSON.stringify(answer, null, 2) }] }));
  assert.equal(r.kind, "answer");
  assert.deepEqual(r.answer.reloaded, answer.reloaded);
  const s = hs.summarize(r.answer);
  assert.match(s, /REDnode swapped MyMod\.archive into the running game in 512 ms/);
  assert.match(s, /Sounds: A sound that just played/);
});
await check("reply: failed files are listed", () => {
  const r = hs.readReply(200, "application/json", rpc({ content: [{ type: "text", text: JSON.stringify({ reloaded: [], failed: [{ file: "C:\\p\\A.archive", why: "REDswap did not take it" }], ms: 3 }) }] }));
  assert.match(hs.summarize(r.answer), /A\.archive was not swapped: REDswap did not take it/);
});
await check("reply: isError is a refusal with REDnode's words", () => {
  assert.deepEqual(hs.readReply(200, "application/json", rpc({ content: [{ type: "text", text: "Load a save first" }], isError: true })), { kind: "refused", why: "Load a save first" });
});
await check("reply: a JSON-RPC error is a refusal", () => {
  const r = hs.readReply(200, "application/json", JSON.stringify({ jsonrpc: "2.0", id: 1, error: { code: -32602, message: "Tool archives_reload not found" } }));
  assert.equal(r.kind, "refused");
  assert.match(r.why, /Tools Manager/);
});
await check("reply: an event stream carries the same message", () => {
  const body = `event: message\ndata: ${rpc({ content: [{ type: "text", text: '{"reloaded":["x.archive"],"failed":[]}' }] })}\n\n`;
  assert.equal(hs.readReply(200, "text/event-stream", body).kind, "answer");
});
await check("any tool's reply: JSON, plain text, a missing package's tool", () => {
  assert.deepEqual(hs.readToolReply(200, "application/json", rpc({ content: [{ type: "text", text: '{"focused":false,"why":"No save loaded"}' }] }), "edgebuilder__focus"), { kind: "answer", value: { focused: false, why: "No save loaded" } });
  assert.deepEqual(hs.readToolReply(200, "application/json", rpc({ content: [{ type: "text", text: "done" }] }), "x"), { kind: "answer", value: "done" });
  const r = hs.readToolReply(200, "application/json", JSON.stringify({ jsonrpc: "2.0", id: 1, error: { code: -32602, message: "Tool edgebuilder__focus not found" } }), "edgebuilder__focus");
  assert.equal(r.kind, "refused");
  assert.match(r.why, /not in the game/);
  assert.deepEqual(hs.readToolReply(401, "application/json", "", "x"), { kind: "unauthorized" });
});
await check("call: nothing listening is unreachable", async () => {
  const server = http.createServer();
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const port = server.address().port;
  await new Promise((r) => server.close(r));
  const r = await hs.callArchivesReload({ port, token: "t" }, ["x.archive"], 5000);
  assert.equal(r.kind, "unreachable");
});

// ---- REDnode's editor channel (REDcode issue #55) ----

/** A stand-in for REDnode's editor channel: what it was sent, answering as REDnode's editor.js does. */
async function editorServer(reply) {
  const seen = [];
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      seen.push({ method: req.method, url: req.url, auth: req.headers.authorization, origin: req.headers.origin, body });
      const [status, answer, wait = 0] = reply(req.url, body);
      setTimeout(() => res.writeHead(status, { "content-type": "application/json" }).end(typeof answer === "string" ? answer : JSON.stringify(answer)), wait);
    });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  return { ch: { port: server.address().port, token: "tok" }, seen, close: () => new Promise((r) => server.close(r)) };
}
const swapWith = async (status, answer, wait, timeoutMs = 5000) => {
  const s = await editorServer(() => [status, answer, wait]);
  try {
    return { r: await hs.swapThroughChannel(s.ch, ["C:\\p\\MyMod.archive"], "MyMod", timeoutMs), seen: s.seen };
  } finally {
    await s.close();
  }
};

await check("editor channel: read from editor.json only while its REDnode runs", () => {
  const f = write(path.join("channel", "editor.json"), JSON.stringify({ port: 5555, token: "tok", version: "0.101.0", pid: process.pid }));
  assert.deepEqual(hs.readEditorChannel(f), { port: 5555, token: "tok", version: "0.101.0", pid: process.pid });
  for (const bad of [{ port: 5555, token: "tok", pid: 99999999 }, { port: 5555, token: "", pid: process.pid }, { port: 0, token: "tok", pid: process.pid }, { port: 5555, token: "tok" }]) {
    fs.writeFileSync(f, JSON.stringify(bad));
    assert.equal(hs.readEditorChannel(f), undefined, JSON.stringify(bad));
  }
  fs.writeFileSync(f, "{ not json");
  assert.equal(hs.readEditorChannel(f), undefined);
  assert.equal(hs.readEditorChannel(path.join(tmp, "channel", "none.json")), undefined);
  assert.equal(hs.editorChannelFile("C:\\L"), path.join("C:\\L", "REDnode", "editor.json"));
});
await check("editor channel: a swap names REDcode, the archives and the mod, and its answer reads as MCP's does", async () => {
  const { r, seen } = await swapWith(200, { ok: true, reloaded: ["C:\\p\\MyMod.archive"], failed: [], via: "redswap", ms: 40 });
  assert.equal(r.kind, "answer");
  assert.match(hs.summarize(r.answer), /REDnode swapped MyMod\.archive into the running game in 40 ms/);
  assert.deepEqual(seen, [{ method: "POST", url: "/editor/archives.reload", auth: "Bearer tok", origin: undefined, body: { editor: "REDcode", files: ["C:\\p\\MyMod.archive"], label: "MyMod" } }]);
});
await check("editor channel: denied, too old, no save, not swapped, and a broken answer", async () => {
  assert.deepEqual((await swapWith(403, { ok: false, reason: "The player denied REDcode archive swaps for this session" })).r, { kind: "denied", why: "The player denied REDcode archive swaps for this session" });
  assert.equal((await swapWith(404, { ok: false, reason: "No call /editor/archives.reload" })).r.kind, "unavailable");
  assert.equal((await swapWith(401, { ok: false, reason: "Send the token" })).r.kind, "unavailable");
  assert.deepEqual((await swapWith(409, { ok: false, reason: "Load a save first" })).r, { kind: "refused", why: "Load a save first" });
  const failed = (await swapWith(422, { ok: false, reason: "REDswap did not take it", reloaded: [], failed: [{ file: "C:\\p\\MyMod.archive", why: "REDswap did not take it" }] })).r;
  assert.equal(failed.kind, "answer");
  assert.match(hs.summarize(failed.answer), /MyMod\.archive was not swapped: REDswap did not take it/);
  assert.deepEqual((await swapWith(422, { ok: false, reason: "The game is saving" })).r, { kind: "refused", why: "The game is saving" });
  assert.equal((await swapWith(200, "<html>")).r.kind, "refused");
});
await check("editor channel: waits for a slow Allow, gives up in time, and takes a closed port as no game", async () => {
  assert.equal((await swapWith(200, { ok: true, reloaded: ["a"], failed: [] }, 400)).r.kind, "answer");
  const late = (await swapWith(200, { ok: true, reloaded: ["a"], failed: [] }, 600, 150)).r;
  assert.equal(late.kind, "refused");
  assert.match(late.why, /no answer/);
  const s = await editorServer(() => [200, {}]);
  await s.close();
  assert.equal((await hs.swapThroughChannel(s.ch, ["a"], "m", 2000)).kind, "unavailable");
});
await check("editor channel: a package's service, answered, refused in words, and missing in an older REDnode", async () => {
  const call = async (status, answer) => {
    const s = await editorServer(() => [status, answer]);
    try {
      return { r: await hs.callServiceThroughChannel(s.ch, "edgebuilder", "focus", [{ sector: "a", entry: 3 }], 5000), body: s.seen[0].body };
    } finally {
      await s.close();
    }
  };
  const ok = await call(200, { ok: true, result: { focused: true } });
  assert.deepEqual(ok.r, { kind: "answer", value: { focused: true } });
  assert.deepEqual(ok.body, { editor: "REDcode", package: "edgebuilder", call: "focus", args: [{ sector: "a", entry: 3 }] });
  assert.equal((await call(403, { ok: false, reason: "denied" })).r.kind, "denied");
  assert.deepEqual((await call(422, { ok: false, reason: "EDGEbuilder is not running" })).r, { kind: "refused", why: "EDGEbuilder is not running" });
  assert.equal((await call(404, { ok: false, reason: 'No package "edgebuilder" is installed' })).r.kind, "refused");
  assert.equal((await call(404, { ok: false, reason: "No call /editor/service.call" })).r.kind, "unavailable");
});
await check("installed: a Deny is said in REDnode's words, and an old channel leaves the MCP hint", () => {
  const on = { installed: true, enabled: false, port: 41820, token: "t" };
  const denied = hs.installedNote(on, { kind: "denied", why: "The player denied REDcode archive swaps for this session" });
  assert.match(denied, /not swapped into the running game\. The player denied REDcode archive swaps for this session\. Restart the game/);
  assert.doesNotMatch(denied, /MCP/);
  assert.match(hs.installedNote(on, { kind: "unavailable", why: "" }), /switch on MCP server.*0\.101\.0 or later needs no switch/);
});

// ---- the export cache's game stamp ----

const fakeGame = (dir, exeBytes) => write(path.join(dir, "bin", "x64", "Cyberpunk2077.exe"), "x".repeat(exeBytes));
const fakeBridge = (gameDir) => ({ info: async () => ({ gameDir }), extract: async (gamePath, out) => { fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, `from ${gameDir}`); } });

await check("cache: a cache from before the stamp is emptied", async () => {
  const root = path.join(tmp, "cacheA");
  write(path.join("cacheA", "game", "archive", "base", "sound", "soundbanks", "sfx_container.opusinfo"), "2.31 index");
  const game = path.join(tmp, "gameA");
  fakeGame("gameA", 10);
  const r = await ec.sourceFile(fakeBridge(game), root, { gamePath: "base\sound\soundbanks\sfx_container.opusinfo" });
  assert.equal(fs.readFileSync(r.file, "utf8"), `from ${game}`);
  assert.ok(fs.readFileSync(path.join(root, "game", "stamp.txt"), "utf8").includes("|10|"));
});
await check("cache: the same game keeps its files", async () => {
  const root = path.join(tmp, "cacheA");
  const file = path.join(root, "game", "archive", "kept.txt");
  fs.writeFileSync(file, "kept");
  await ec.sourceFile(fakeBridge(path.join(tmp, "gameA")), root, { gamePath: "kept.txt" });
  assert.equal(fs.readFileSync(file, "utf8"), "kept");
});
await check("cache: a patched game (another exe) empties it", async () => {
  const root = path.join(tmp, "cacheA");
  fakeGame("gameA", 12);
  const r = await ec.sourceFile(fakeBridge(path.join(tmp, "gameA")), root, { gamePath: "kept.txt" });
  assert.equal(fs.readFileSync(r.file, "utf8"), `from ${path.join(tmp, "gameA")}`);
});
await check("cache: another game folder empties it", async () => {
  const root = path.join(tmp, "cacheA");
  fakeGame("gameB", 12);
  const r = await ec.sourceFile(fakeBridge(path.join(tmp, "gameB")), root, { gamePath: "kept.txt" });
  assert.equal(fs.readFileSync(r.file, "utf8"), `from ${path.join(tmp, "gameB")}`);
});
await check("cache: no game loaded leaves it alone", async () => {
  const root = path.join(tmp, "cacheA");
  const before = fs.readFileSync(path.join(root, "game", "stamp.txt"), "utf8");
  assert.equal(await ec.gameCacheReady(fakeBridge(null), root), undefined);
  assert.equal(fs.readFileSync(path.join(root, "game", "stamp.txt"), "utf8"), before);
});
await check("cache: files on disk are never touched", async () => {
  const f = write("project/source/archive/base/x.mesh", "mine");
  const r = await ec.sourceFile(fakeBridge(path.join(tmp, "gameC")), path.join(tmp, "cacheA"), { file: f });
  assert.equal(r.file, f);
  assert.equal(fs.readFileSync(f, "utf8"), "mine");
});

// ---- Add to Library ---------------------------------------------------------------------------------
const ref = (p) => ({ DepotPath: { $type: "ResourcePath", $storage: "string", $value: p }, Flags: "Default" });
const G = {
  "base\\props\\chair.mesh": { externalMaterials: [ref("base\\props\\chair.mi"), ref("engine\\materials\\x.mi")], local: { MultilayerSetup: ref("base\\props\\chair.mlsetup"), Mask: ref("base\\props\\chair.mlmask"), none: { DepotPath: { $type: "ResourcePath", $storage: "uint64", $value: "0" } }, hashed: { DepotPath: { $type: "ResourcePath", $storage: "uint64", $value: "123" } } } },
  "base\\props\\chair.mi": { baseMaterial: ref("base\\materials\\metal_base.remt"), d: ref("base\\props\\chair_d.xbm"), gone: ref("base\\props\\gone.xbm"), loop: ref("base\\props\\chair.mesh"), bad: ref("..\\..\\evil.xbm") },
  "base\\props\\chair.mlsetup": { layer: ref("base\\surfaces\\materials\\metal.mltemplate"), micro: ref("base\\surfaces\\microblends\\m.xbm") },
  "base\\props\\chair_d.xbm": "leaf",
  "base\\props\\chair.mlmask": "leaf",
};
const libBridge = (game = G) => {
  const seen = { read: [] };
  return {
    seen,
    async toJson(p) { seen.read.push(p); if (!(p in game)) throw new Error("not in the game"); return { json: JSON.stringify(game[p]) }; },
    async fileToJson(f) { seen.read.push(f); return { json: fs.readFileSync(f, "utf8") }; },
    async extractMany(items) {
      const failed = [];
      let extracted = 0;
      for (const i of items) {
        if (i.path in game) { fs.mkdirSync(path.dirname(i.outFile), { recursive: true }); fs.writeFileSync(i.outFile, "game:" + i.path); extracted++; } else failed.push(i.path);
      }
      return { extracted, bytes: extracted * 10, failed };
    },
  };
};
const main = "base\\props\\chair.mesh";
const add = async (b, opts = {}, source = { path: main }) => lib.writeAsset(b, source, await lib.planAsset(b, source), { root: path.join(tmp, "lib"), tool: "REDcode 1.0", gameVersion: "2.5", ...opts });

await check("library: references: named ones and hash-only ones, no zero hashes", () => {
  const r = lib.referencesIn(G[main]);
  assert.deepEqual([...r.named].sort(), ["base\\props\\chair.mi", "base\\props\\chair.mlmask", "base\\props\\chair.mlsetup", "engine\\materials\\x.mi"]);
  assert.equal(r.unnamed, 1);
});
await check("library: the walk takes materials and textures, and leaves game-wide files", async () => {
  const p = await lib.planAsset(libBridge(), { path: main });
  assert.deepEqual(p.take.sort(), ["base\\props\\chair.mesh", "base\\props\\chair.mi", "base\\props\\chair.mlmask", "base\\props\\chair.mlsetup", "base\\props\\chair_d.xbm", "base\\props\\gone.xbm"]);
  assert.deepEqual(p.stay, ["base\\materials\\metal_base.remt", "base\\surfaces\\materials\\metal.mltemplate", "base\\surfaces\\microblends\\m.xbm", "engine\\materials\\x.mi"]);
  assert.deepEqual(p.badPaths, ["..\\..\\evil.xbm"]);
  assert.equal(p.unnamed, 1);
});
await check("library: the main file is taken even from a shared folder, and has to exist", async () => {
  const path2 = "base\\surfaces\\m.mi";
  const p = await lib.planAsset(libBridge({ [path2]: {} }), { path: path2 });
  assert.deepEqual(p.take, [path2]);
  await assert.rejects(lib.planAsset(libBridge(), { path: "base\\nothing.mesh" }), /not in the game/);
});
await check("library: an item: asset.json as asked, files at their game paths, a missing file reported", async () => {
  const r = await add(libBridge(), { folder: "Production/Meshes" });
  assert.equal(r.relative, "Production/Meshes/chair.mesh.asset");
  const a = JSON.parse(fs.readFileSync(path.join(r.item, "asset.json"), "utf8"));
  assert.match(a.id, /^[0-9a-f]{16}$/);
  assert.deepEqual({ ...a, id: 0, history: 0 }, { format: 1, id: 0, name: "chair", kind: "mesh", main, version: 1, from: { game: main, gameVersion: "2.5" }, license: "game", history: 0 });
  assert.equal(a.history[0].tool, "REDcode 1.0");
  assert.equal(a.history[0].did, "Added from the game");
  assert.equal(fs.readFileSync(path.join(r.item, "source", "archive", "base", "props", "chair_d.xbm"), "utf8"), "game:base\\props\\chair_d.xbm");
  assert.equal(fs.existsSync(path.join(r.item, "source", "archive", "base", "surfaces")), false);
  assert.deepEqual(r.missing, ["base\\props\\gone.xbm"]);
  assert.equal(r.files, 5);
});
await check("library: Use the game path, and the name is lowercase", async () => {
  const game = { "base\\Props\\Big_Chair.MESH": {} };
  const r = await add(libBridge(game), { folder: "Dev", gamePathFolders: true }, { path: "base\\Props\\Big_Chair.MESH" });
  assert.equal(r.relative, "Dev/base/Props/big_chair.mesh.asset");
  assert.equal(JSON.parse(fs.readFileSync(path.join(r.item, "asset.json"), "utf8")).name, "Big_Chair");
});
await check("library: an item already there stops, or goes beside it, or is replaced keeping id and name", async () => {
  const opts = { folder: "Twice" };
  const first = await add(libBridge(), opts);
  const fileOf = (r) => JSON.parse(fs.readFileSync(path.join(r.item, "asset.json"), "utf8"));
  const was = fileOf(first);
  fs.writeFileSync(path.join(first.item, "asset.json"), JSON.stringify({ ...was, name: "My chair" }));
  await assert.rejects(add(libBridge(), opts), (e) => e instanceof lib.ItemExists);
  const other = await add(libBridge(), { ...opts, ifExists: "another" });
  assert.equal(other.relative, "Twice/chair_2.mesh.asset");
  assert.notEqual(fileOf(other).id, was.id);
  fs.writeFileSync(path.join(first.item, "note.txt"), "gone after a replace");
  const again = await add(libBridge(), { ...opts, ifExists: "replace" });
  const now = fileOf(again);
  assert.deepEqual([now.id, now.name, now.version, now.history.length], [was.id, "My chair", 2, 2]);
  assert.equal(fs.existsSync(path.join(again.item, "note.txt")), false);
});
await check("library: nothing half made is left when it fails", async () => {
  const b = libBridge();
  const plan = await lib.planAsset(b, { path: main });
  b.extractMany = async () => { throw new Error("disk full"); };
  const root = path.join(tmp, "libFail");
  await assert.rejects(lib.writeAsset(b, { path: main }, plan, { root, folder: "F", tool: "t" }), /disk full/);
  assert.deepEqual(fs.readdirSync(path.join(root, "F")), []);
});
await check("library: a project's copies win, and a file only in the project is the modder's own", async () => {
  const dir = path.join(tmp, "proj");
  const own = "edgemodders\\new\\thing.mesh";
  write("proj/source/archive/edgemodders/new/thing.mesh", JSON.stringify({ a: ref("base\\props\\chair_d.xbm"), b: ref("edgemodders\\new\\thing.mi") }));
  write("proj/source/archive/edgemodders/new/thing.mi", JSON.stringify({}));
  write("proj/source/archive/base/props/chair_d.xbm", "mine");
  const r = await add(libBridge(), { folder: "P" }, { path: own, project: { name: "Proj", dir } });
  assert.equal(fs.readFileSync(path.join(r.item, "source", "archive", "base", "props", "chair_d.xbm"), "utf8"), "mine");
  const a = JSON.parse(fs.readFileSync(path.join(r.item, "asset.json"), "utf8"));
  assert.deepEqual(a.from, { project: "Proj", path: own });
  assert.equal(a.license.source, "own");
  assert.equal(a.history[0].did, "Added from project Proj");
});
await check("library: a project's edited copy of a game file still carries the game's terms", async () => {
  const dir = path.join(tmp, "proj2");
  write("proj2/source/archive/base/props/chair.mesh", JSON.stringify({}));
  const r = await add(libBridge(), { folder: "P2" }, { path: main, project: { name: "Proj2", dir } });
  assert.equal(JSON.parse(fs.readFileSync(path.join(r.item, "asset.json"), "utf8")).license, "game");
});
await check("library: folders: the modder's, without items or hidden ones; nothing leaves the root", () => {
  const root = path.join(tmp, "libList");
  write("libList/Prod/Meshes/chair.mesh.asset/source/x.txt", "");
  write("libList/Prod/b.bake/x.txt", "");
  write("libList/.redcode-add-1/x.txt", "");
  assert.deepEqual(lib.libraryFolders(root), ["Prod", "Prod/Meshes"]);
  assert.equal(lib.safeFolder("Prod\\Meshes/"), "Prod/Meshes");
  assert.equal(lib.safeFolder(undefined), "");
  for (const bad of ["..", "a/../b", "C:/x", "a/b.mesh.asset", "con:"]) assert.throws(() => lib.safeFolder(bad), bad);
  assert.equal(lib.safeGamePath("a/../b.xbm"), undefined);
  assert.equal(lib.safeGamePath("base/x/y.xbm"), "base\\x\\y.xbm");
});
await check("library: the root: read, written keeping other fields, refused inside the game", async () => {
  const file = path.join(tmp, "cfg", "library.json");
  assert.equal(lib.readLibraryRoot(file), undefined);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ other: 1 }));
  const root = lib.writeLibraryRoot(path.join(tmp, "rootA"), file);
  assert.equal(lib.readLibraryRoot(file), root);
  assert.equal(JSON.parse(fs.readFileSync(file, "utf8")).other, 1);
  await assert.rejects(add(libBridge(), { root: path.join(tmp, "game", "Library"), gameDir: path.join(tmp, "game") }), /inside the game/);
});

// ---- the Library view and Add to Project (REDcode issue #23) ----
const libItem = (root, rel, asset, files = {}) => {
  const dir = path.join(root, ...rel.split("/"));
  fs.mkdirSync(dir, { recursive: true });
  if (asset) fs.writeFileSync(path.join(dir, rel.endsWith(".bake") ? "bake.json" : "asset.json"), JSON.stringify(asset));
  for (const [f, text] of Object.entries(files)) {
    const out = path.join(dir, ...f.split("/"));
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, text);
  }
  return dir;
};
const chairAsset = (version = 1) => ({ format: 1, id: "a1b2c3d4e5f60718", name: "Chair", kind: "mesh", main: "base\\props\\chair.mesh", version, history: [{ tool: "REDcode 0.10.6", did: "Added from the game" }] });
const chairFiles = (v = "1") => ({ "source/archive/base/props/chair.mesh": `mesh ${v}`, "source/archive/base/props/chair_d.xbm": `xbm ${v}` });

await check("library view: a folder lists folders, items and model files; the kind from the folder's name, the tool from history", () => {
  const root = path.join(tmp, "lv1");
  libItem(root, "Meshes/chair.mesh.asset", chairAsset(), chairFiles());
  libItem(root, "Meshes/jacket.prop.asset", { format: 1, id: "p1", name: "Red jacket", kind: "mesh", version: 3, history: [{ tool: "EDGEfab 0.1.0" }] }, { "source/archive/x/jacket.ent": "e" });
  libItem(root, "Meshes/street.bake", { id: "b1", version: 2 });
  libItem(root, "Meshes/.hidden", null);
  libItem(root, "Meshes/Sub", null);
  write("lv1/Meshes/model.glb", "glb");
  write("lv1/Meshes/notes.txt", "x");
  const l = lib.listLibraryFolder(path.join(root, "Meshes"));
  assert.deepEqual(l.folders.map((f) => path.basename(f)), ["Sub"]);
  assert.deepEqual(l.items.map((i) => [i.name, i.kind, i.tool ?? null, i.addable]), [
    ["Chair", "mesh", "REDcode", true],
    ["Red jacket", "prop", "EDGEfab", false],
    ["street", "bake", null, false],
  ]);
  assert.deepEqual(l.models.map((f) => path.basename(f)), ["model.glb"]);
  assert.equal(lib.libraryItems(root).length, 3);
});

await check("library: Add to Project copies the item's files and writes REDcode's entry, keeping other tools' entries and fields", () => {
  const root = path.join(tmp, "lv2");
  const item = libItem(root, "Meshes/chair.mesh.asset", chairAsset(), chairFiles());
  const proj = path.join(tmp, "lv2proj");
  write("lv2proj/source/library.json", JSON.stringify({ format: 1, extra: "kept", items: [{ id: "p1", by: "edgefab", kind: "prop", path: "x", version: 3, files: ["source/raw/x.json"] }] }));
  const plan = lib.planAddToProject(item, proj);
  assert.deepEqual(plan.clashes, []);
  assert.deepEqual(plan.files, ["source/archive/base/props/chair.mesh", "source/archive/base/props/chair_d.xbm"]);
  const r = lib.addItemToProject(plan, root, proj);
  assert.deepEqual(r, { files: 2, replaced: false, removed: 0 });
  assert.equal(fs.readFileSync(path.join(proj, "source", "archive", "base", "props", "chair.mesh"), "utf8"), "mesh 1");
  const note = JSON.parse(fs.readFileSync(path.join(proj, "source", "library.json"), "utf8"));
  assert.equal(note.extra, "kept");
  assert.equal(note.items.length, 2);
  assert.equal(note.items[0].by, "edgefab");
  const ours = note.items[1];
  assert.deepEqual({ ...ours, added: 0 }, { id: "a1b2c3d4e5f60718", kind: "mesh", path: "Meshes/chair.mesh.asset", version: 1, added: 0, by: "redcode", files: plan.files });
});

await check("library: Add to Project asks about the project's own files only, and removes files the item no longer has", () => {
  const root = path.join(tmp, "lv3");
  const item = libItem(root, "chair.mesh.asset", chairAsset(), chairFiles());
  const proj = path.join(tmp, "lv3proj");
  write("lv3proj/source/archive/base/props/chair_d.xbm", "the modder's own");
  const first = lib.planAddToProject(item, proj);
  assert.deepEqual(first.clashes, ["source/archive/base/props/chair_d.xbm"]);
  lib.addItemToProject(first, root, proj);
  // Version 2 drops the texture and adds a normal map: the earlier files are not clashes, the dropped one goes.
  fs.rmSync(path.join(item, "source", "archive", "base", "props", "chair_d.xbm"));
  libItem(root, "chair.mesh.asset", chairAsset(2), { "source/archive/base/props/chair.mesh": "mesh 2", "source/archive/base/props/chair_n.xbm": "n" });
  const again = lib.planAddToProject(item, proj);
  assert.deepEqual(again.clashes, []);
  assert.equal(again.previous.version, 1);
  assert.deepEqual(lib.addItemToProject(again, root, proj), { files: 2, replaced: true, removed: 1 });
  assert.equal(fs.existsSync(path.join(proj, "source", "archive", "base", "props", "chair_d.xbm")), false);
  assert.equal(fs.readFileSync(path.join(proj, "source", "archive", "base", "props", "chair.mesh"), "utf8"), "mesh 2");
  const note = JSON.parse(fs.readFileSync(path.join(proj, "source", "library.json"), "utf8"));
  assert.equal(note.items.length, 1);
  assert.equal(note.items[0].version, 2);
});

await check("library: an earlier entry's file that would leave the project's source folder is never removed", () => {
  const root = path.join(tmp, "lv4");
  const item = libItem(root, "chair.mesh.asset", chairAsset(), chairFiles());
  const proj = path.join(tmp, "lv4proj");
  const outside = write("lv4outside.txt", "keep me");
  write("lv4proj/source/library.json", JSON.stringify({ format: 1, items: [{ id: "a1b2c3d4e5f60718", by: "redcode", kind: "mesh", path: "chair.mesh.asset", version: 1, files: ["../../lv4outside.txt", "../lv4proj.cpmodproj"] }] }));
  lib.addItemToProject(lib.planAddToProject(item, proj), root, proj);
  assert.equal(fs.readFileSync(outside, "utf8"), "keep me");
});

await check("library: Refresh Project from Library finds items by id, else by path: newer, same, missing", () => {
  const root = path.join(tmp, "lv5");
  const proj = path.join(tmp, "lv5proj");
  libItem(root, "Moved/chair.mesh.asset", chairAsset(3), chairFiles("3"));
  libItem(root, "lamp.mesh.asset", { ...chairAsset(1), id: "ffff000011112222", name: "Lamp" }, chairFiles());
  write("lv5proj/source/library.json", JSON.stringify({ format: 1, items: [
    { id: "a1b2c3d4e5f60718", by: "redcode", kind: "mesh", path: "chair.mesh.asset", version: 1, files: [] },
    { id: "old-id", by: "redcode", kind: "mesh", path: "lamp.mesh.asset", version: 1, files: [] },
    { id: "gone", by: "redcode", kind: "mesh", path: "gone.mesh.asset", version: 1, files: [] },
    { id: "p1", by: "edgefab", kind: "prop", path: "x", version: 1, files: [] },
  ] }));
  const s = lib.projectLibraryState(proj, root);
  assert.deepEqual(s.map((x) => [x.entry.id, x.state, x.item?.name ?? null]), [
    ["a1b2c3d4e5f60718", "newer", "Chair"],
    ["old-id", "same", "Lamp"],
    ["gone", "missing", null],
  ]);
});

await check("library: other tools' items and bakes are theirs to add, and an item needs an id", () => {
  const root = path.join(tmp, "lv6");
  const prop = libItem(root, "jacket.prop.asset", { id: "p1", name: "Red jacket", history: [{ tool: "EDGEfab 0.1.0" }] }, { "source/archive/x/jacket.ent": "e" });
  const bake = libItem(root, "street.bake", { id: "b1" }, { "source/archive/x.streamingsector": "s" });
  const noId = libItem(root, "chair.mesh.asset", { name: "Chair" }, chairFiles());
  const proj = path.join(tmp, "lv6proj");
  assert.throws(() => lib.planAddToProject(prop, proj), /prop that EDGEfab adds/);
  assert.throws(() => lib.planAddToProject(bake, proj), /EDGEbuilder's Include in project/);
  assert.throws(() => lib.planAddToProject(noId, proj), /has no id/);
});

// A made clip as EDGEfab #7 has it in a project: source/raw/<mod>/anims/<name>/ and source/archive/<mod>/anims/<name>/.
const madeClipProject = (dir, extra = {}) => {
  const rec = { kind: "anim", id: "c0ffee-clip-id", name: "Waves", anim: { rig: "base\\animations\\rig\\man_base.rig", seconds: 2.5, fps: 30, rootMotion: false, loop: true, name: "wave" }, madeBy: "REDcode 0.10.17", license: { source: "uthana", note: "n" }, draft: [{ step: "trim" }], ...extra };
  write(`${dir}/source/raw/mymod/anims/wave/wave.edgefab.json`, JSON.stringify(rec));
  write(`${dir}/source/raw/mymod/anims/wave/wave.glb`, "glb");
  write(`${dir}/source/raw/mymod/anims/wave/wave.base.glb`, "base");
  write(`${dir}/source/archive/mymod/anims/wave/wave.anims`, "anims");
  return path.join(tmp, dir);
};

await check("library: a made clip is found from its record, its .glb or its .anims, and nothing else", () => {
  const proj = madeClipProject("mc1");
  for (const f of ["source/raw/mymod/anims/wave/wave.edgefab.json", "source/raw/mymod/anims/wave/wave.glb", "source/archive/mymod/anims/wave/wave.anims"]) {
    const c = lib.madeClipOf(proj, path.join(proj, ...f.split("/")));
    assert.equal(c?.name, "wave", f);
    assert.equal(c.rel, "mymod/anims/wave");
    assert.equal(c.record.id, "c0ffee-clip-id");
  }
  assert.equal(lib.madeClipOf(proj, path.join(proj, "source", "raw", "mymod", "anims", "wave", "wave.base.glb")), undefined);
  write("mc1/source/raw/other/props/chair/chair.edgefab.json", JSON.stringify({ kind: "prop", id: "p" }));
  assert.equal(lib.madeClipOf(proj, path.join(proj, "source", "raw", "other", "props", "chair", "chair.edgefab.json")), undefined);
  const propClip = madeClipProject("mc1b", { kind: "prop" });
  assert.equal(lib.madeClipOf(propClip, path.join(propClip, "source", "raw", "mymod", "anims", "wave", "wave.edgefab.json")), undefined);
});

await check("library: Add to Library on a made clip writes the agreed anim item, and updates it by id", async () => {
  const proj = madeClipProject("mc2");
  const root = path.join(tmp, "mc2lib");
  fs.mkdirSync(root, { recursive: true });
  const clip = lib.madeClipOf(proj, path.join(proj, "source", "archive", "mymod", "anims", "wave", "wave.anims"));
  const r = await lib.writeAnimAsset(clip, { name: "MyMod", dir: proj }, { root, folder: "Anims", tool: "REDcode test" });
  assert.equal(r.relative, "Anims/wave.anim.asset");
  assert.equal(r.kind, "anim");
  assert.equal(r.files, 4);
  const asset = JSON.parse(fs.readFileSync(path.join(r.item, "asset.json"), "utf8"));
  assert.equal(asset.kind, "anim");
  assert.equal(asset.id, "c0ffee-clip-id");
  assert.equal(asset.name, "Waves");
  assert.equal(asset.main, "source/raw/mymod/anims/wave/wave.glb");
  assert.deepEqual(asset.anim, { rig: "base\\animations\\rig\\man_base.rig", seconds: 2.5, fps: 30, rootMotion: false, loop: true, name: "wave" });
  assert.equal(asset.license.source, "uthana");
  assert.equal(fs.readFileSync(path.join(r.item, ...asset.main.split("/")), "utf8"), "glb");
  assert.ok(fs.existsSync(path.join(r.item, "source", "archive", "mymod", "anims", "wave", "wave.anims")));
  const rec = JSON.parse(fs.readFileSync(path.join(r.item, "source", "raw", "mymod", "anims", "wave", "wave.edgefab.json"), "utf8"));
  assert.equal(rec.draft, undefined, "the project's unapplied steps stay in the project");
  assert.equal(rec.id, "c0ffee-clip-id");
  // The Library view lists it as REDcode's, and Add to Project takes both folders back.
  const item = lib.readLibraryItem(r.item);
  assert.equal(item.kind, "anim");
  assert.equal(item.addable, true);
  const other = path.join(tmp, "mc2proj");
  const plan = lib.planAddToProject(r.item, other);
  assert.deepEqual(plan.files.sort(), ["source/archive/mymod/anims/wave/wave.anims", "source/raw/mymod/anims/wave/wave.base.glb", "source/raw/mymod/anims/wave/wave.edgefab.json", "source/raw/mymod/anims/wave/wave.glb"]);
  lib.addItemToProject(plan, root, other);
  assert.equal(lib.madeClipOf(other, path.join(other, "source", "raw", "mymod", "anims", "wave", "wave.glb"))?.record.id, "c0ffee-clip-id");
  // The same clip again stops unless asked to replace; then, from any folder the modder picks: its own item, one version up, the id kept.
  await assert.rejects(lib.writeAnimAsset(clip, { name: "MyMod", dir: proj }, { root, folder: "Elsewhere", tool: "REDcode test" }), /already in the Library/);
  const again = await lib.writeAnimAsset(clip, { name: "MyMod", dir: proj }, { root, folder: "Elsewhere", ifExists: "replace", tool: "REDcode test" });
  assert.equal(again.item, r.item);
  assert.equal(again.version, 2);
  assert.equal(again.id, "c0ffee-clip-id");
  // Add Another: a second animation, with an id of its own.
  const second = await lib.writeAnimAsset(clip, { name: "MyMod", dir: proj }, { root, folder: "Anims", ifExists: "another", tool: "REDcode test" });
  assert.equal(second.relative, "Anims/wave_2.anim.asset");
  assert.match(second.id, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/, "a UUID, as made clips' ids are");
  assert.equal(JSON.parse(fs.readFileSync(path.join(second.item, "asset.json"), "utf8")).name, "wave_2", "it reads apart from the first");
  assert.equal(lib.readLibraryItem(second.item).name, "wave_2");
  const third = await lib.writeAnimAsset(clip, { name: "MyMod", dir: proj }, { root, folder: "Other", ifExists: "another", tool: "REDcode test" });
  assert.equal(lib.readLibraryItem(third.item).name, "wave (2)");
  // Another animation of the same name in the folder is never written over.
  const proj3 = madeClipProject("mc3", { id: "another-clip" });
  const clip3 = lib.madeClipOf(proj3, path.join(proj3, "source", "raw", "mymod", "anims", "wave", "wave.glb"));
  await assert.rejects(lib.writeAnimAsset(clip3, { name: "Mod3", dir: proj3 }, { root, folder: "Anims", tool: "REDcode test" }), /already in the Library/);
});

await check("Add to Library: a folder rename waits for a file held open, and says so if it stays open", async () => {
  const dir = path.join(tmp, "rename");
  const from = path.join(dir, "from");
  fs.mkdirSync(path.join(from, "sub"), { recursive: true });
  const file = path.join(from, "sub", "x.bin");
  fs.writeFileSync(file, "x");
  const fd = fs.openSync(file, "r");
  await assert.rejects(lib.renameFolder(from, path.join(dir, "to"), [10, 10]), /something has a file in it open/);
  setTimeout(() => fs.closeSync(fd), 100);
  await lib.renameFolder(from, path.join(dir, "to"), [50, 100, 200, 400, 800]);
  assert.ok(fs.existsSync(path.join(dir, "to", "sub", "x.bin")));
  await assert.rejects(lib.renameFolder(path.join(dir, "none"), path.join(dir, "to2"), [10]), /ENOENT/);
});

// ---- the open contract (REDcode issue #22) ----------------------------------------------------

const opens = require("../dist/opens.js");
const edgehack = {
  id: "edgemodders.edgehack",
  packageJSON: {
    displayName: "EDGEhack",
    edgemodders: {
      opens: [
        { tweakdb: { type: "Item", flat: "itemType", is: "ItemType.Prt_Program" }, command: "edgehack.openQuickhack" },
        { tweakdb: { type: "ObjectAction", flat: "isQuickHack", is: true }, command: "edgehack.openQuickhack" },
        { files: "**/*.quickhack.json", command: "edgehack.openFile" },
      ],
    },
  },
};

await check("open contract: a tool's tweakdb claims are read, in order, with its display name", () => {
  const claims = opens.readClaims([{ id: "other.ext", packageJSON: { name: "other" } }, edgehack]);
  assert.equal(claims.length, 2);
  assert.deepEqual(claims[0], { tweakdb: { type: "Item", flat: "itemType", is: "ItemType.Prt_Program" }, command: "edgehack.openQuickhack", extension: "edgemodders.edgehack", title: "EDGEhack" });
  assert.deepEqual(claims[1].tweakdb, { type: "ObjectAction", flat: "isQuickHack", is: true });
});

await check("open contract: malformed entries are skipped and said, a files entry is not an error", () => {
  const said = [];
  const claims = opens.readClaims(
    [
      { id: "a.list", packageJSON: { edgemodders: { opens: { tweakdb: {} } } } },
      { id: "b.bad", packageJSON: { edgemodders: { opens: [{ tweakdb: { type: "Item" } }, { tweakdb: { type: "Item", flat: "x" }, command: "b.c" }, { tweakdb: { type: "Item" }, command: "b.ok" }] } } },
      edgehack,
    ],
    (m) => said.push(m),
  );
  assert.deepEqual(claims.map((c) => c.command), ["b.ok", "edgehack.openQuickhack", "edgehack.openQuickhack"]);
  assert.equal(claims[0].title, "b.bad");
  assert.equal(said.length, 3, said.join("\n"));
});

await check("open contract: files claims are read, a first choice goes before one that opens the type too (#70)", () => {
  const said = [];
  const claims = opens.readFileClaims(
    [
      { id: "a.look", packageJSON: { displayName: "Look", edgemodders: { opens: [{ files: { ext: ["mlsetup", ".MLTemplate"], also: ["mesh", "mlsetup"] }, command: "look.open" }] } } },
      { id: "b.fab", packageJSON: { name: "fab", edgemodders: { opens: [{ files: { ext: ["mesh"] }, command: "fab.open", arg: "path", label: "Edit as a Prop" }] } } },
      { id: "c.bad", packageJSON: { edgemodders: { opens: [{ files: { ext: [] }, command: "c.open" }, { files: { ext: ["wem"] } }, { files: { ext: ["wem"] }, command: "c.open", arg: "uri" }] } } },
      edgehack, // its files entry is a pattern, which the contract never had
    ],
    (m) => said.push(m),
  );
  assert.deepEqual(claims[0], { ext: ["mlsetup", "mltemplate"], also: ["mesh"], command: "look.open", extension: "a.look", title: "Look", label: "Open in Look" });
  assert.equal(claims.length, 2);
  assert.equal(said.length, 4, said.join("\n"));
  assert.deepEqual(opens.claimsForFile("base\\a.b\\x.MESH", claims).map((c) => c.label), ["Edit as a Prop", "Open in Look"]);
  assert.deepEqual(opens.claimsForFile("base\\a.mesh\\x", claims), []);
  assert.deepEqual(opens.fileArg(claims[1], "base\\x.mesh"), { path: "base\\x.mesh" });
  assert.equal(opens.fileArg(claims[0], "base\\x.mesh"), "base\\x.mesh");
});

await check("open contract: EDGEanim claims the game's .anims (#70)", () => {
  const packageJSON = JSON.parse(fs.readFileSync(new URL("../../edgeanim/package.json", import.meta.url), "utf8"));
  const [claim] = opens.claimsForFile("base\\x.anims", opens.readFileClaims([{ id: "edgemodders.edgeanim", packageJSON }]));
  assert.equal(claim.command, "edgeanim.game.open");
  assert.equal(claim.label, "Open in EDGEanim");
  assert.ok(packageJSON.contributes.commands.some((c) => c.command === claim.command));
});

await check("open contract: flat values match as tweakdb.records gives them", () => {
  assert.equal(opens.flatIs("ItemType.Prt_Program", "itemtype.prt_program"), true);
  assert.equal(opens.flatIs("ItemType.Con_Ammo", "ItemType.Prt_Program"), false);
  assert.equal(opens.flatIs(true, true), true);
  assert.equal(opens.flatIs(false, true), false);
  assert.equal(opens.flatIs("true", true), false);
  assert.equal(opens.flatIs(["Tags.A", "Tags.Quickhack"], "tags.quickhack"), true);
  assert.equal(opens.flatIs({ key: "LocKey#1", text: "x" }, "LocKey#1"), true);
  assert.equal(opens.flatIs(undefined, true), false);
  assert.equal(opens.matchKey({ type: "Item", flat: "itemType", is: "X" }), opens.matchKey({ type: "item", flat: "itemType", is: "X" }));
});

// ---- Search and Filter in the side bar views (the owner's rule, 2026-12-20): src/viewSearchFilter.ts ----

const { build: buildSf } = await import("esbuild");
const sfOut = path.join(tmp, "viewSearchFilter.cjs");
await buildSf({ entryPoints: [path.join(import.meta.dirname, "../src/viewSearchFilter.ts")], outfile: sfOut, bundle: true, platform: "node", format: "cjs", logLevel: "error" });
const sf = require(sfOut);

await check("filter: every typed word, any order, any case, each in any field", () => {
  const f = sf.wordFilter("  Quadra   TYPE66 ");
  assert.equal(f.text, "Quadra TYPE66");
  assert.equal(f.test("Vehicle.v_sport1_quadra_type66"), true);
  assert.equal(f.test("Vehicle.v_sport1_quadra_turbo"), false, "a word missing");
  assert.equal(f.test("Vehicle.type66", "quadra"), true, "words split across fields");
  assert.equal(f.test(undefined, null, ""), false);
  assert.equal(sf.wordFilter("   "), undefined, "an empty input clears");
});
await check("filter: exactly what was typed, no loose matching; / and \\ are the same", () => {
  const f = sf.wordFilter("jacket");
  assert.equal(f.test("Items.Jacket_01"), true);
  assert.equal(f.test("Items.Jackets"), true, "a part of a word is in it");
  assert.equal(f.test("Items.Jakcet"), false, "no fuzzy match");
  assert.equal(sf.wordFilter("props/chairs").test("props\\chairs\\stool.prop.asset"), true);
});
await check("numbers: one format in every view, 5,000", () => {
  assert.equal(sf.num(5000), "5,000");
  assert.equal(sf.num(1234567), "1,234,567");
  assert.equal(sf.count(1, "file"), "1 file");
  assert.equal(sf.count(5000, "file"), "5,000 files");
});
await check("header: search and filter, each on its own and both, joined with a dot", () => {
  assert.equal(sf.viewHeader({}), undefined);
  assert.equal(sf.viewHeader({ search: { words: "silverhand", found: 1234 } }), 'Search: "silverhand" (1,234 found)');
  assert.equal(sf.viewHeader({ filter: { words: "items jacket" } }), 'Filter: "items jacket"');
  assert.equal(sf.viewHeader({ search: { words: "silverhand", found: 3 }, filter: { words: "LocKey#1" } }), 'Search: "silverhand" (3 found) · Filter: "LocKey#1"');
  assert.equal(sf.viewHeader({ filter: { words: "base", note: "only the first 5 of 9 looked through" } }), 'Filter: "base" (only the first 5 of 9 looked through)');
  assert.equal(sf.viewHeader({ search: { words: "osp", found: 3, note: "the first 20 of 31 items kept" } }), 'Search: "osp" (3 found; the first 20 of 31 items kept)');
  assert.equal(sf.viewHeader({ search: { words: "osp", note: "reading the game's files; loading item names" } }), 'Search: "osp" (reading the game\'s files; loading item names)', "no count while it reads");
  assert.equal(sf.viewHeader({ search: { words: "osp" } }), 'Search: "osp" (searching)');
  assert.equal(sf.viewHeader({ search: { words: "os", note: "give it at least 3 letters" } }), 'Search: "os" (give it at least 3 letters)', "a search too short to run claims no count");
});
await check("empty: says which of the two emptied the list", () => {
  assert.equal(sf.emptyText({}), undefined);
  assert.equal(sf.emptyText({ filter: { words: "zzz" } }), 'Nothing matches the filter "zzz".');
  assert.equal(sf.emptyText({ search: { words: "zzz", found: 0 } }), 'The search for "zzz" found nothing.');
  assert.equal(sf.emptyText({ search: { words: "zzz", found: 0 }, filter: { words: "a" } }), 'The search for "zzz" found nothing.', "the search emptied it first");
  assert.equal(sf.emptyText({ search: { words: "johnny", found: 40 } }), undefined, "hits and no filter: not empty");
  assert.equal(sf.emptyText({ search: { words: "johnny", found: 40 }, filter: { words: "zzz" } }), 'Nothing matches the filter "zzz" among the 40 the search for "johnny" found.');
  assert.equal(sf.emptyText({ search: { words: "johnny", found: 40, held: 40 }, filter: { words: "zzz" } }), 'Nothing matches the filter "zzz" among the 40 the search for "johnny" found.', "every hit held");
  assert.equal(
    sf.emptyText({ search: { words: "johnny", found: 1234, held: 500 }, filter: { words: "zzz" } }),
    'Nothing matches the filter "zzz" in the first 500 of the 1,234 the search for "johnny" found.',
    "a capped search says how many the filter tested",
  );
  assert.equal(sf.emptyText({ search: { words: "jacket" }, filter: { words: "zzz" } }), undefined, "nothing to say while the search reads");
  assert.equal(
    sf.emptyText({ filter: { words: "base zzz", within: 'in the first 5,000 paths with "base"' } }),
    'Nothing matches the filter "base zzz" in the first 5,000 paths with "base".',
    "a capped filter says where it looked, still in the filter's words",
  );
});
await check("message: the header, the empty text when empty, then the view's own notes", () => {
  assert.equal(sf.viewWord({}), undefined, "no word beside the title with neither on");
  assert.equal(sf.viewWord({ filter: { words: "a" } }), "filter");
  assert.equal(sf.viewWord({ search: { words: "a" } }), "search");
  assert.equal(sf.viewWord({ search: { words: "a" }, filter: { words: "b" } }, "en-us"), "en-us · search · filter");
  assert.equal(sf.viewWord({}, "en-us"), "en-us", "the view's own text stays");
  assert.equal(sf.viewMessage({}), undefined);
  assert.equal(sf.viewMessage({}, { notes: [undefined] }), undefined);
  assert.equal(sf.viewMessage({ filter: { words: "x" } }, { empty: true }), 'Filter: "x" · Nothing matches the filter "x".');
  assert.equal(sf.viewMessage({ filter: { words: "jacket" } }, { notes: ["the first 5,000 of 6,000 records shown", undefined] }), 'Filter: "jacket" · the first 5,000 of 6,000 records shown');
});
await check("one helper: every REDcode view and EDGEanim take the header and the box from the shared files", () => {
  const src = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
  for (const f of ["src/assetBrowser.ts", "src/projectExplorer.ts", "src/tweakView.ts", "src/locView.ts", "src/libraryView.ts", "../edgeanim/src/extension.ts"])
    assert.match(src(f), /viewSearchFilter"/, `${f} uses viewSearchFilter.ts`);
  for (const f of ["src/extension.ts", "src/tweakView.ts", "src/locView.ts", "src/libraryView.ts", "../edgeanim/src/extension.ts"])
    assert.match(src(f), /showViewInput\(/, `${f} opens the shared box`);
  assert.doesNotMatch(src("src/treeFilter.ts"), /export function (viewHeader|emptyText)/, "no second header in treeFilter.ts");
  assert.doesNotMatch(src("src/gameSearch.ts"), /export function wordsInput/, "no second box in gameSearch.ts");
});
// ---- open folders across a Filter or a Search (src/openRows.ts; EDGEfx's efccda6): VS Code forgets a row once it is gone ----

const orOut = path.join(tmp, "openRows.cjs");
await buildSf({ entryPoints: [path.join(import.meta.dirname, "../src/openRows.ts")], outfile: orOut, bundle: true, platform: "node", format: "cjs", logLevel: "error" });
const { OpenRows } = require(orOut);

await check("open rows: a folder the modder opened is open again after a filter hid it; one shut under a filter stays shut", () => {
  // A view's events, as vscode.TreeView sends them: the folder is the row's element, a key per row from the view.
  const fire = { expand: [], collapse: [] };
  const view = {
    onDidExpandElement: (fn) => (fire.expand.push(fn), { dispose: () => fire.expand.splice(fire.expand.indexOf(fn), 1) }),
    onDidCollapseElement: (fn) => (fire.collapse.push(fn), { dispose: () => fire.collapse.splice(fire.collapse.indexOf(fn), 1) }),
  };
  const rows = new OpenRows();
  const sub = rows.follow(view, (row) => row.path);
  const open = (row) => fire.expand.forEach((fn) => fn({ element: row }));
  const shut = (row) => fire.collapse.forEach((fn) => fn({ element: row }));
  assert.equal(rows.isOpen("base\\characters"), false, "folders start shut");
  open({ path: "base\\characters" });
  open({ path: "base\\characters\\garment" });
  // A filter opens its folders by itself (VS Code sends no event for that); what the modder shuts stays shut.
  shut({ path: "base\\characters\\garment\\shut_before" });
  rows.narrow(true);
  assert.equal(rows.isOpenNarrowed("base\\characters\\garment\\shut_before", true), true, "a folder shut before the filter opens, so its matches show");
  assert.equal(rows.isOpenNarrowed("ep1", true), true);
  shut({ path: "base\\weapons" });
  rows.narrow(true); // the next word typed
  assert.equal(rows.isOpenNarrowed("base\\weapons", true), false, "one shut under the filter stays shut for the next word");
  open({ path: "base\\weapons" });
  assert.equal(rows.isOpenNarrowed("base\\weapons", true), true, "until the modder opens it");
  shut({ path: "base\\weapons" });
  open({ path: "base\\vehicles" });
  assert.equal(rows.isOpenNarrowed("base\\vehicles", false), true, "one opened under a filter that leaves folders shut stays open");
  rows.narrow(false);
  assert.equal(rows.isOpen("base\\weapons"), false, "after Clear it is still shut");
  assert.equal(rows.isOpen("base\\vehicles"), true, "and the opened one open");
  rows.narrow(true);
  assert.equal(rows.isOpenNarrowed("base\\weapons", true), true, "a new filter shows its matches again");
  rows.narrow(false);
  assert.equal(rows.isOpen("base\\characters"), true, "open again after Clear the Filter");
  assert.equal(rows.isOpen("base\\characters\\garment"), true, "and the folder inside it");
  assert.equal(rows.isOpen("ep1"), false, "a folder only the filter opened goes back to what the modder had");
  shut({ path: "base\\characters" });
  assert.equal(rows.isOpen("base\\characters"), false, "one the modder shut comes back shut");
  assert.equal(rows.isOpen("base\\characters\\garment"), true, "and the one inside keeps its own state, as VS Code keeps it");
  sub.dispose();
  assert.equal(fire.expand.length + fire.collapse.length, 0, "dispose stops following");
  const openFirst = new OpenRows(true);
  assert.equal(openFirst.isOpen("anims"), true, "a view whose folders start open (EDGEanim's Desk and Library)");
  openFirst.note("anims", false);
  openFirst.note(undefined, false);
  assert.equal(openFirst.isOpen("anims"), false, "keeps the ones the modder shut");
  openFirst.note("anims", true);
  assert.equal(openFirst.isOpen("anims"), true);
});
await check("open rows: every view with folders and a Filter or Search follows the modder's open folders", () => {
  const src = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
  for (const f of ["src/assetBrowser.ts", "src/tweakView.ts", "src/libraryView.ts", "../edgeanim/src/extension.ts"]) assert.match(src(f), /openRows"/, `${f} uses openRows.ts`);
  const ext = src("src/extension.ts");
  assert.match(ext, /assets\.followOpen\(assetsView\)/, "Game Assets follows its view");
  assert.match(ext, /tweakTree\.followOpen\(tweakTree\.view\)/, "TweakDB follows its view");
  assert.match(src("src/libraryView.ts"), /tree\.followOpen\(view\)/, "the Library follows its view");
  assert.match(ext, /projectView\.onDidExpandElement\(\(e\) => explorer\.remember/, "the Project view keeps its own, across restarts too");
  const anim = src("../edgeanim/src/extension.ts");
  for (const v of ["desk", "project", "library", "game"]) assert.match(anim, new RegExp(`${v}\\.opened\\.follow\\(${v}View`), `EDGEanim's ${v} view follows its view`);
  // Filtered, a row is drawn open, so a match never hides inside a row the modder shut earlier, but for one shut under the filter.
  assert.match(anim, /this\.filter\.words \? this\.opened\.isOpenNarrowed\(r\.id, true\) : this\.opened\.isOpen\(r\.id\);/, "EDGEanim's Desk and Project");
  assert.match(anim, /filtered \? this\.opened\.isOpenNarrowed\(n\.rel, true\)/, "EDGEanim's Library");
  assert.match(anim, /this\.open \? this\.opened\.isOpenNarrowed\(n\.path, true\)/, "EDGEanim's Animations");
  assert.equal(anim.match(/this\.opened\.narrow\(/g)?.length, 3, "each of EDGEanim's trees says when its filter is on");
  for (const f of ["src/assetBrowser.ts", "src/tweakView.ts", "src/libraryView.ts", "src/projectExplorer.ts"]) {
    assert.match(src(f), /\.narrow\(!!/, `${f} says when its filter is on`);
    assert.match(src(f), /isOpenNarrowed\(/, `${f} keeps what the modder shut under it`);
  }
});
await check("the palette's Filter the Library... has its key before the view draws; a failed LocKeys search drops the older hits", () => {
  const src = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
  const lib = src("src/libraryView.ts");
  const reg = lib.slice(lib.indexOf("export function registerLibraryView"));
  assert.match(reg.slice(0, reg.indexOf("const addToProject")), /markLibrary\(\);/, "registerLibraryView sets redcode.hasLibrary at activation");
  assert.match(lib.slice(lib.indexOf("  refresh(): void {"), lib.indexOf("  get filterText")), /markLibrary\(\)/, "and at each refresh");
  const loc = src("src/locView.ts");
  const caught = loc.indexOf("} catch (e) {", loc.indexOf("async search("));
  const failure = loc.slice(caught, loc.indexOf("this.showSummary();", caught));
  assert.match(failure, /this\.results = undefined;/, "a failed search clears the earlier search's hits");
  assert.match(loc, /words: f\.query, note: `failed: /, "and the header names the failed search's own words");
});

// ---- the animation view's clips (REDcode issue #21) ------------------------------------------

const anims = require("../dist/animsGlb.js");

/** A small .glb as WolvenKit writes an .anims: two bones, two clips, all accessors in one buffer view. */
function animsFixture(file) {
  const floats = [0, 1, 2, /* clip 0 times */ 0, 0, 0, 1, 1, 1, 2, 2, 2, /* clip 0 positions */ 0, 0.5, /* clip 1 times */ 5, 5, 5, 6, 6, 6 /* clip 1 positions */];
  const bin = Buffer.from(new Float32Array(floats).buffer);
  const scalar = (byteOffset, count, max) => ({ bufferView: 0, byteOffset, componentType: 5126, count, type: "SCALAR", min: [0], max: [max] });
  const vec3 = (byteOffset, count) => ({ bufferView: 0, byteOffset, componentType: 5126, count, type: "VEC3" });
  const json = {
    asset: { version: "2.0" },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ name: "Root", children: [1] }, { name: "Hips", translation: [0, 1, 0] }],
    skins: [{ joints: [0, 1], inverseBindMatrices: 99, name: "Armature" }],
    animations: [
      { name: "walk", channels: [{ sampler: 0, target: { node: 1, path: "translation" } }], samplers: [{ input: 0, output: 1, interpolation: "LINEAR" }] },
      { name: "idle", channels: [{ sampler: 0, target: { node: 1, path: "translation" } }], samplers: [{ input: 2, output: 3, interpolation: "LINEAR" }] },
    ],
    accessors: [scalar(0, 3, 2), vec3(12, 3), scalar(48, 2, 0.5), vec3(56, 2)],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: bin.length }],
    buffers: [{ byteLength: bin.length }],
  };
  const text = Buffer.from(JSON.stringify(json));
  const pad = Buffer.alloc((4 - (text.length % 4)) % 4, 0x20);
  const head = Buffer.alloc(20);
  head.write("glTF", 0, "latin1");
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(20 + text.length + pad.length + 8 + bin.length, 8);
  head.writeUInt32LE(text.length + pad.length, 12);
  head.writeUInt32LE(0x4e4f534a, 16);
  const binHead = Buffer.alloc(8);
  binHead.writeUInt32LE(bin.length, 0);
  binHead.writeUInt32LE(0x004e4942, 4);
  fs.writeFileSync(file, Buffer.concat([head, text, pad, binHead, bin]));
}

/** A .glb in a Buffer: its JSON and its binary chunk. */
function parseGlb(b) {
  const jsonLength = b.readUInt32LE(12);
  const json = JSON.parse(b.subarray(20, 20 + jsonLength).toString("utf8"));
  const at = 20 + jsonLength;
  return { json, bin: at < b.length ? b.subarray(at + 8, at + 8 + b.readUInt32LE(at)) : undefined };
}

await check("animations: the list gives each clip's name, length and frames", () => {
  const file = path.join(tmp, "list.anims.glb");
  animsFixture(file);
  assert.deepEqual(anims.animsList(anims.readAnimsGlb(file)), [
    { name: "walk", duration: 2, frames: 3 },
    { name: "idle", duration: 0.5, frames: 2 },
  ]);
});

await check("animations: the skeleton has the bones and no keys or binary", () => {
  const file = path.join(tmp, "skel.anims.glb");
  animsFixture(file);
  const { json, bin } = parseGlb(anims.animsSkeleton(anims.readAnimsGlb(file)));
  assert.equal(bin, undefined);
  assert.deepEqual(json.nodes.map((n) => n.name), ["Root", "Hips"]);
  assert.deepEqual(json.skins, [{ joints: [0, 1] }]);
  assert.equal(json.animations, undefined);
  assert.equal(json.accessors, undefined);
});

await check("animations: a clip holds only its own keys, from a shared buffer view", () => {
  const file = path.join(tmp, "clip.anims.glb");
  animsFixture(file);
  const glb = anims.readAnimsGlb(file);
  const { json, bin } = parseGlb(anims.animsClip(glb, 1));
  assert.deepEqual(json.animations.map((a) => a.name), ["idle"]);
  assert.equal(json.accessors.length, 2);
  assert.equal(bin.length, 8 + 24, "2 times and 2 positions, nothing of the other clip");
  const read = (i) => {
    const a = json.accessors[i];
    const v = json.bufferViews[a.bufferView];
    const n = a.count * (a.type === "VEC3" ? 3 : 1);
    return Array.from({ length: n }, (_, k) => bin.readFloatLE(v.byteOffset + a.byteOffset + k * 4));
  };
  const s = json.animations[0].samplers[0];
  assert.deepEqual(read(s.input), [0, 0.5]);
  assert.deepEqual(read(s.output), [5, 5, 5, 6, 6, 6]);
  assert.equal(json.accessors[s.input].max[0], 0.5);
  assert.throws(() => anims.animsClip(glb, 2), /No animation 2/);
});

await check("run game: the exe starts without ELECTRON_RUN_AS_NODE, everything else kept (#24)", () => {
  const inst = require("../dist/install.js");
  const env = inst.gameEnv({ ELECTRON_RUN_AS_NODE: "1", Electron_Run_As_Node: "1", PATH: "C:\\Windows", APPDATA: "x" });
  assert.deepEqual(env, { PATH: "C:\\Windows", APPDATA: "x" });
  const mine = { ELECTRON_RUN_AS_NODE: "1" };
  inst.gameEnv(mine);
  assert.equal(mine.ELECTRON_RUN_AS_NODE, "1", "REDcode's own environment is left as it is");
  const exe = inst.launchTarget("D:\\GOG Games\\Cyberpunk 2077", "auto", false);
  assert.equal(exe.kind, "exe", "a GOG install takes the exe route");
});

await check("pack and play: archives REDnode swapped into the game are the project's for the next install", () => {
  const inst = require("../dist/install.js");
  const dir = path.join(tmp, "swapproj");
  const game = path.join(tmp, "swapgame");
  const project = { file: path.join(dir, "Swap.cpmodproj"), dir, name: "Swap", modName: "Swap" };
  const packedArchive = path.join(dir, "packed", "archive", "pc", "mod", "Swap.archive");
  fs.mkdirSync(path.dirname(packedArchive), { recursive: true });
  fs.writeFileSync(packedArchive, "new");
  fs.mkdirSync(path.join(dir, "packed", "r6", "tweaks"), { recursive: true });
  fs.writeFileSync(path.join(dir, "packed", "r6", "tweaks", "swap.yaml"), "x");
  // REDnode copied the archive into the game; nothing recorded yet, so it looks like someone else's.
  fs.mkdirSync(path.join(game, "archive", "pc", "mod"), { recursive: true });
  fs.writeFileSync(path.join(game, "archive", "pc", "mod", "Swap.archive"), "new");
  assert.deepEqual(inst.planInstall(project, game).foreign, ["archive/pc/mod/Swap.archive"]);
  // REDnode reports the packed path, with whatever case the drive letter has.
  const reported = packedArchive.replace(/^[A-Z]:/, (d) => d.toLowerCase());
  assert.deepEqual(inst.recordSwapped(project, game, [reported, path.join(tmp, "elsewhere.archive")]), ["archive/pc/mod/Swap.archive"]);
  assert.deepEqual(inst.planInstall(project, game).foreign, []);
  assert.deepEqual(inst.recordSwapped(project, game, [packedArchive]), [], "a second swap adds nothing");
  // An install then takes it out and puts the new one in, with nothing backed up.
  const record = inst.installDirect(project, game, () => undefined);
  assert.deepEqual(record.backedUp, []);
  assert.deepEqual(inst.recordSwapped(project, path.join(tmp, "othergame"), [packedArchive]), [], "another game folder's record is left alone");
});

// ---- New File (docs/design/new-file.md) ----

const nf = require("../dist/newFile.js");
const nfProject = { file: path.join(tmp, "nf", "My Mod.cpmodproj"), dir: path.join(tmp, "nf"), name: "My Mod", modName: "MyMod", author: "", email: "", description: "", version: "1.0.0" };

await check("new file: a name is checked as a game path", () => {
  assert.equal(nf.checkGameName("mymod\\icons\\atlas"), undefined);
  assert.equal(nf.checkGameName("mymod/icons/atlas_01.v2"), undefined, "/ and dots inside a name are fine");
  assert.match(nf.checkGameName("My Atlas"), /No spaces/);
  assert.match(nf.checkGameName("MyAtlas"), /Lowercase/);
  assert.match(nf.checkGameName("mymod\\\\atlas"), /empty/);
  assert.match(nf.checkGameName("mymod\\..\\atlas"), /\.\./);
  assert.match(nf.checkGameName("atlas#1"), /a to z/);
  assert.match(nf.checkGameName(".atlas"), /dot/);
  assert.match(nf.checkGameName("  "), /Type a name/);
  assert.equal(nf.checkTextName("MyMod"), undefined, "text files may have capitals");
  assert.match(nf.checkTextName("my\\mod"), /letters/);
});

await check("new file: the name gets its extension once, and the folder comes from where it was clicked", () => {
  assert.equal(nf.withExtension("mymod/atlas", ".inkatlas"), "mymod\\atlas.inkatlas");
  assert.equal(nf.withExtension("atlas.inkatlas", ".inkatlas"), "atlas.inkatlas");
  assert.equal(nf.withExtension("MyMod", ".archive.xl"), "MyMod.archive.xl");
  const archive = path.join(nfProject.dir, "source", "archive");
  assert.equal(nf.gameFolderOf(nfProject, path.join(archive, "base", "gameplay", "gui", "mymod")), "base\\gameplay\\gui\\mymod");
  assert.equal(nf.gameFolderOf(nfProject, path.join(nfProject.dir, "source", "raw", "mymod", "icons")), "mymod\\icons", "Raw mirrors Archive");
  assert.equal(nf.gameFolderOf(nfProject, archive), "");
  assert.equal(nf.gameFolderOf(nfProject, path.join(nfProject.dir, "source", "resources", "r6")), "");
  assert.equal(nf.gameFolderOf(nfProject, undefined), "");
  assert.equal(nf.gamePathFor("mymod\\icons", "Atlas.inkatlas"), "mymod\\icons\\atlas.inkatlas");
  assert.equal(nf.gamePathFor("", "mymod\\atlas.inkatlas"), "mymod\\atlas.inkatlas");
  assert.equal(nf.nameFrom("C:\\pictures\\My Icon (2).PNG"), "my_icon_2");
  assert.equal(nf.nameFrom("base\\gameplay\\gui\\common\\icons\\atlas_tabs_1080p.xbm"), "atlas_tabs_1080p");
});

await check("new file: text files go to their usual folders with one comment line", () => {
  const res = path.join(nfProject.dir, "source", "resources");
  assert.equal(nf.textFileTarget(nfProject, nf.newFileType("tweakxl"), "MyMod.yaml"), path.join(res, "r6", "tweaks", "MyMod", "MyMod.yaml"));
  assert.equal(nf.textFileTarget(nfProject, nf.newFileType("archivexl"), "MyMod.archive.xl"), path.join(res, "MyMod.archive.xl"), "packed beside the archive");
  assert.equal(nf.textFileTarget(nfProject, nf.newFileType("redscript"), "MyMod.reds"), path.join(res, "r6", "scripts", "MyMod", "MyMod.reds"));
  for (const id of ["tweakxl", "archivexl", "redscript"]) {
    const text = nf.textFileContent(nf.newFileType(id), nfProject);
    assert.equal(text.split("\n").filter(Boolean).length, 1, id);
    assert.match(text, /MyMod/);
  }
  assert.match(nf.textFileContent(nf.newFileType("redscript"), nfProject), /^\/\//);
  assert.match(nf.textFileContent(nf.newFileType("tweakxl"), nfProject), /^#/);
  assert.equal(nf.defaultTextName({ ...nfProject, modName: "My Mod!" }), "My_Mod_");
});

await check("new file: an atlas starts with its texture and one part covering it; a material on its base", () => {
  // REDbridge 0.15.0's cr2w.createInstance("inkTextureAtlas"), shortened: three empty slots.
  const slot = { $type: "inkTextureSlot", parts: [], slices: [], texture: { DepotPath: { $type: "ResourcePath", $storage: "uint64", $value: "0" }, Flags: "Soft" } };
  const defaults = { $type: "inkTextureAtlas", activeTexture: "StaticTexture", isSingleTextureMode: 1, slots: { Elements: [slot, { ...slot }, { ...slot }] }, textureResolution: "UltraHD_3840_2160" };
  const root = nf.atlasRoot(defaults, "mymod\\icons\\atlas.xbm");
  assert.equal(root.slots.Elements.length, 3, "the other two slots stay");
  const first = root.slots.Elements[0];
  assert.equal(first.texture.DepotPath.$value, "mymod\\icons\\atlas.xbm");
  assert.equal(first.texture.DepotPath.$storage, "string");
  assert.equal(first.parts.length, 1);
  assert.deepEqual(first.parts[0].partName, { $type: "CName", $storage: "string", $value: "whole" }, "a CName in its full form, as cr2w.fromJson needs");
  assert.deepEqual(first.parts[0].clippingRectInUVCoords, { $type: "RectF", Bottom: 1, Left: 0, Right: 1, Top: 0 });
  assert.equal(defaults.slots.Elements[0].parts.length, 0, "the defaults are not changed");
  const mi = nf.materialRoot({ $type: "CMaterialInstance", values: [] }, "engine\\materials\\multilayered.mt");
  assert.equal(mi.baseMaterial.DepotPath.$value, "engine\\materials\\multilayered.mt");
  assert.equal(nf.checkBaseMaterial("base\\materials\\glass_onesided.mt"), undefined);
  assert.match(nf.checkBaseMaterial("base\\materials\\glass.mesh"), /\.mt/);
  const json = JSON.parse(nf.cr2wJson(root));
  assert.equal(json.Data.RootChunk.cookingPlatform, "PLATFORM_PC", "written for the PC, as the game's own files");
  assert.equal(json.Data.Version, 195);
  assert.equal(json.Header.DataType, "CR2W");
});

await check("new file: an image's size comes from its header, and an odd side is caught before the import", () => {
  const { PNG } = require("pngjs");
  const png = new PNG({ width: 1195, height: 64 });
  assert.deepEqual(nf.imageSize(PNG.sync.write(png), ".png"), { width: 1195, height: 64 });
  // A JPEG with an APP0 segment before its frame header, as cameras and stock sites write them.
  const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, ...Buffer.from("JFIF\0"), 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xff, 0xc2, 0x00, 0x11, 8, 0x17, 0xdc, 0x04, 0xaa, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]);
  assert.deepEqual(nf.imageSize(jpg, "jpg"), { width: 1194, height: 6108 });
  const tga = Buffer.alloc(18);
  tga.writeUInt16LE(512, 12);
  tga.writeUInt16LE(255, 14);
  assert.deepEqual(nf.imageSize(tga, ".TGA"), { width: 512, height: 255 });
  const dds = Buffer.alloc(128);
  dds.write("DDS ", 0, "latin1");
  dds.writeUInt32LE(256, 12);
  dds.writeUInt32LE(1024, 16);
  assert.deepEqual(nf.imageSize(dds, ".dds"), { width: 1024, height: 256 });
  const bmp = Buffer.alloc(54);
  bmp.write("BM", 0, "latin1");
  bmp.writeInt32LE(300, 18);
  bmp.writeInt32LE(-200, 22);
  assert.deepEqual(nf.imageSize(bmp, ".bmp"), { width: 300, height: 200 }, "a top-down BMP has a negative height");
  assert.equal(nf.imageSize(Buffer.from("not an image"), ".png"), undefined);
  assert.equal(nf.imageSize(Buffer.alloc(64), ".tiff"), undefined, "TIFF is left to WolvenKit");
  assert.equal(nf.hasOddSide({ width: 1195, height: 64 }), true);
  assert.equal(nf.hasOddSide({ width: 1194, height: 6108 }), false);
  assert.equal(nf.hasOddSide({ width: 512, height: 255 }), true);
});

await check("new file: Resize offers each odd side one pixel shorter, and scales the pixels to it", () => {
  assert.deepEqual(nf.evenSize({ width: 1195, height: 64 }), { width: 1194, height: 64 });
  assert.deepEqual(nf.evenSize({ width: 513, height: 255 }), { width: 512, height: 254 });
  assert.deepEqual(nf.evenSize({ width: 1, height: 3 }), { width: 2, height: 2 }, "a 1-pixel side grows to 2");
  assert.deepEqual(nf.evenSize({ width: 64, height: 32 }), { width: 64, height: 32 });
  // A 3 x 1 image, red, green, blue: scaled to 2 x 2, the left keeps red's side and the right blue's.
  const src = { width: 3, height: 1, data: new Uint8Array([255, 0, 0, 255, 0, 255, 0, 128, 0, 0, 255, 0]) };
  const out = nf.resizeRgba(src, 2, 2);
  assert.equal(out.data.length, 16);
  assert.ok(out.data[0] > out.data[2] && out.data[6] > out.data[4], "left is redder than blue, right is bluer than red");
  assert.deepEqual([...out.data.slice(0, 8)], [...out.data.slice(8, 16)], "both rows alike, from one source row");
  assert.ok(out.data[3] > 128 && out.data[7] < 128, "alpha is scaled too");
  // A flat colour stays exactly that colour.
  const flat = { width: 5, height: 3, data: new Uint8Array(5 * 3 * 4).map((_, i) => [10, 20, 30, 255][i % 4]) };
  const f = nf.resizeRgba(flat, 4, 2);
  assert.ok(f.data.every((v, i) => v === [10, 20, 30, 255][i % 4]));
  // Through PNG bytes, with pngjs as REDcode ships it.
  const { PNG } = require("pngjs");
  const png = new PNG({ width: 65, height: 33 });
  png.data.fill(200);
  const resized = PNG.sync.read(nf.resizePng(PNG.sync.write(png), 64, 32));
  assert.equal(resized.width, 64);
  assert.equal(resized.height, 32);
  assert.equal(resized.data[0], 200);
});

// ---- The redcode REDnode package: every window's project (issue #32) ----

await check("redcode REDnode package: installed, updated, and never put back to an older version", () => {
  const rs = require("../dist/rednodeService.js");
  const game = path.join(tmp, "pkggame");
  const apps = path.join(game, "red4ext", "plugins", "REDnode", "apps");
  fs.mkdirSync(apps, { recursive: true });
  fs.writeFileSync(path.join(apps, "..", "REDnode.dll"), "");
  const make = (v) => {
    const src = path.join(tmp, `pkgsrc-${v}`, "redcode");
    fs.mkdirSync(src, { recursive: true });
    fs.writeFileSync(path.join(src, "rednode-app.json"), JSON.stringify({ id: "redcode", version: v }));
    fs.writeFileSync(path.join(src, "service.mjs"), `// ${v}`);
    return src;
  };
  const installedVersion = () => JSON.parse(fs.readFileSync(path.join(apps, "redcode", "rednode-app.json"), "utf8")).version;
  assert.equal(rs.syncRednodePackage(make("0.2.0"), game).state, "installed");
  assert.equal(rs.syncRednodePackage(make("0.1.0"), game).state, "newer");
  assert.equal(installedVersion(), "0.2.0");
  assert.equal(rs.syncRednodePackage(make("0.10.0"), game).state, "updated");
  assert.equal(installedVersion(), "0.10.0");
  assert.equal(rs.syncRednodePackage(make("0.10.0"), game).state, "current");
  assert.ok(rs.compareVersions("0.2.0", "0.10.0") < 0);
});

await check("redcode service: Try in Game asks for the slots again when their files are gone from the game", async () => {
  const before = process.env.LOCALAPPDATA;
  const local = path.join(tmp, "slotslocal");
  const game = path.join(tmp, "slotsgame");
  const pkg = path.join(game, "red4ext", "plugins", "REDnode", "apps", "redcode");
  const mods = path.join(game, "archive", "pc", "mod");
  const sdk = path.join(pkg, "node_modules", "rednode");
  for (const d of [path.join(local, "REDcode"), sdk, mods]) fs.mkdirSync(d, { recursive: true });
  process.env.LOCALAPPDATA = local;
  try {
    const rs = require("../dist/rednodeService.js");
    fs.writeFileSync(path.join(sdk, "package.json"), JSON.stringify({ name: "rednode", type: "module", main: "index.js" }));
    fs.writeFileSync(
      path.join(sdk, "index.js"),
      [
        "export const service = { emit() {} };",
        "export const game = { instance: {} };",
        "export const api = { GetPlayer: async () => ({ GetWorldPosition: async () => ({ X: 0, Y: 0, Z: 0 }), GetWorldForward: async () => ({ X: 0, Y: 1, Z: 0 }) }) };",
        "const did = (globalThis.__slots = []);",
        "export const world = { spawn: async () => (did.push('spawn'), { id: { hash: '1' } }), entity: async () => ({}), remove: async () => true, speak: async () => (did.push('speak'), { slot: 1, stringId: '1', swapMs: 1, ended: true, ms: 1 }), speakSetup: async () => (did.push('setup'), { slots: [1, 2, 3, 4] }) };",
      ].join("\n"),
    );
    fs.copyFileSync(new URL("../rednode/redcode/service.mjs", import.meta.url), path.join(pkg, "service.mjs"));
    const line = path.join(tmp, "slots.anims");
    fs.writeFileSync(line, "x");
    const said = { set: line, clip: "f_ABC", wem: line, seconds: 0.1 };
    const note = path.join(local, "REDcode", "speak-setup.json");
    await import(new URL(`file:///${path.join(pkg, "service.mjs").split(path.sep).join("/")}`).href);
    assert.deepEqual(await rs.requestSpeak(said).then((a) => [a.needsSetup, a.missing]), [true, undefined], "never set up");
    fs.writeFileSync(note, JSON.stringify({ at: "2026-01-01T00:00:00Z", slots: 4 }));
    fs.writeFileSync(path.join(mods, "zzz_rednode_speak.archive"), "");
    assert.deepEqual((await rs.requestSpeak(said)).missing, ["zzz_rednode_speak.archive.xl"], "the note says set up, the .xl is gone");
    assert.deepEqual(globalThis.__slots, [], "nobody is spawned for it");
    fs.writeFileSync(path.join(mods, "zzz_rednode_speak.archive.xl"), "");
    assert.equal((await rs.requestSpeak(said)).said.slot, 1, "both files there: the line is said");
    fs.rmSync(path.join(mods, "zzz_rednode_speak.archive.xl"));
    assert.equal((await rs.requestSpeak(said, true)).setup, true);
    fs.writeFileSync(path.join(mods, "zzz_rednode_speak.archive.xl"), "");
    assert.equal((await rs.requestSpeak(said)).restart, true, "installed in this run: the game must restart");
  } finally {
    process.env.LOCALAPPDATA = before;
  }
});

await check("redcode service: every window's project, the last focused first; a closed window drops out; project() stays", async () => {
  const local = path.join(tmp, "localappdata");
  const before = process.env.LOCALAPPDATA;
  process.env.LOCALAPPDATA = local;
  try {
    const rs = require("../dist/rednodeService.js");
    const ref = (name) => ({ name, modName: name, file: `C:\\p\\${name}\\${name}.cpmodproj`, dir: `C:\\p\\${name}`, archive: "a", raw: "r", resources: "s", packed: "k" });
    // This process is one window; a second window is another live process, and a third is gone.
    rs.publishProject(ref("MineFirst"), true);
    const other = path.join(local, "REDcode", "projects", `${process.ppid}.json`);
    fs.writeFileSync(other, JSON.stringify({ pid: process.ppid, updated: "2030-01-01T00:00:00Z", focusedAt: "2030-01-01T00:00:00Z", project: ref("FocusedLater") }));
    const dead = path.join(local, "REDcode", "projects", "999999.json");
    fs.writeFileSync(dead, JSON.stringify({ pid: 999999, updated: "2031-01-01T00:00:00Z", focusedAt: "2031-01-01T00:00:00Z", project: ref("Closed") }));
    // The package's own service.mjs, with a stand-in for REDnode's rednode module.
    const pkg = path.join(tmp, "rnpkg");
    fs.mkdirSync(path.join(pkg, "node_modules", "rednode"), { recursive: true });
    fs.writeFileSync(path.join(pkg, "node_modules", "rednode", "package.json"), JSON.stringify({ name: "rednode", type: "module", main: "index.js" }));
    // Its game API is a settings system with the two display lists, counting ConfirmChanges.
    fs.writeFileSync(
      path.join(pkg, "node_modules", "rednode", "index.js"),
      [
        "export const service = { emit: (...a) => (globalThis.__emits ??= []).push(a) };",
        "export const game = { instance: {} };",
        "const list = (values, index) => ({ values, index, GetValue: async function () { return this.values[this.index]; }, GetValues: async function () { return this.values; }, GetIndex: async function () { return this.index; }, SetIndex: async function (i) { this.index = i; } });",
        "const vars = (globalThis.__display ??= { WindowMode: list(['Windowed', 'BorderlessWindowed', 'Fullscreen'], 1), Resolution: list(['1280x720', '1920x1080', '3840x2160'], 2), confirmed: 0 });",
        "const settings = { GetVar: async (_group, name) => vars[name] ?? null, ConfirmChanges: async () => { vars.confirmed++; } };",
        "export const api = { GameInstance: { GetSettingsSystem: async () => settings, GetUISystem: async () => ({ SetGlobalThemeOverride: async (t) => void (globalThis.__theme = t), ClearGlobalThemeOverride: async () => void (globalThis.__theme = null) }) }, GetPlayer: async () => globalThis.__noPlayer ? null : { GetWorldPosition: async () => ({ X: -1350.5, Y: 470.25, Z: 12 }), GetWorldForward: async () => ({ X: 0, Y: 1, Z: 0 }) } };",
      ].join("\n"),
    );
    fs.writeFileSync(path.join(pkg, "package.json"), JSON.stringify({ type: "module" }));
    fs.copyFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "rednode", "redcode", "service.mjs"), path.join(pkg, "service.mjs"));
    const svc = await import(new URL(`file:///${path.join(pkg, "service.mjs").split(path.sep).join("/")}`).href);
    const all = svc.projects();
    assert.deepEqual(all.map((p) => p.name), ["FocusedLater", "MineFirst"], "live windows only, the last focused first");
    assert.ok(all.every((p) => typeof p.focusedAt === "string" && p.dir && p.archive));
    assert.equal(fs.existsSync(dead), false, "a closed window's file is cleared");
    assert.equal(svc.project().name, "MineFirst", "project() still answers project.json, the window that published last");
    rs.withdrawProject();
    assert.equal(fs.existsSync(rs.windowStateFile()), false, "withdrawing removes this window's file");
    assert.deepEqual(svc.projects().map((p) => p.name), ["FocusedLater"]);
    assert.equal(svc.project(), null);
    const manifest = JSON.parse(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "rednode", "redcode", "rednode-app.json"), "utf8"));
    assert.notEqual(manifest.version, "0.1.0", "service.mjs changed, so the package's version is raised and installed copies update");

    // The game's display, asked through the request file (Run Game in Tab's size selector).
    assert.deepEqual(await svc.display(), { windowMode: "BorderlessWindowed", resolution: "3840x2160", windowModes: ["Windowed", "BorderlessWindowed", "Fullscreen"], resolutions: ["1280x720", "1920x1080", "3840x2160"] });
    const read = await rs.requestDisplay({}, 6000);
    assert.equal(read.resolution, "3840x2160");
    assert.equal(read.changed, false, "a request that names nothing changes nothing");
    assert.equal(globalThis.__display.confirmed, 0);
    const set = await rs.requestDisplay({ windowMode: "Windowed", resolution: "1920x1080" }, 6000);
    assert.deepEqual([set.windowMode, set.resolution, set.changed], ["Windowed", "1920x1080", true]);
    assert.equal(globalThis.__display.confirmed, 1, "both values, one confirm");
    await assert.rejects(rs.requestDisplay({ resolution: "1000x700" }, 6000), /does not list the resolution 1000x700/);
    assert.equal((await svc.display()).resolution, "1920x1080", "a size the game does not list changes nothing");
    assert.equal(manifest.version, "0.6.0");
    // Try in Game (made lines W3): the stand-in REDnode has no world, as one older than world.speak, so the package
    // still loads and only the speak request says what it needs. (The setup, restart and speak answers are checked
    // against a stand-in world by a scratch script; docs/testing.md, Made lines W3.)
    const madeSet = path.join(tmp, "set.anims");
    fs.writeFileSync(madeSet, "x");
    await assert.rejects(rs.requestSpeak({ set: madeSet, clip: "f_ABC", wem: madeSet, seconds: 1 }), /needs REDnode 0\.93\.0 or later/);

    // The Theme Editor's Try in Game: a theme of its own goes over the game's colors and off again, and nothing else does.
    const started = await rs.requestTheme("EdgeTry_v1", 6000);
    assert.ok(Math.abs(Date.now() - process.uptime() * 1000 - started) < 2000, "it says when this game was started");
    assert.equal(globalThis.__theme, "EdgeTry_v1");
    await assert.rejects(rs.requestTheme("Johnny", 6000), /not a theme of REDcode's/);
    await rs.requestTheme(undefined, 6000);
    assert.equal(globalThis.__theme, null);

    // V's place for REDcode: Open Sector Here, through place-request.json (docs/design/sector-layers.md, L4).
    assert.deepEqual(await rs.requestPlace(6000).then((p) => [p.position, p.forward]), [[-1350.5, 470.25, 12], [0, 1, 0]]);
    globalThis.__noPlayer = true;
    await assert.rejects(rs.requestPlace(6000), /load a save/);
    globalThis.__noPlayer = false;

    // openSector from the game: no window answers, then one of two takes it, the one with the project.
    const none = await svc.openSector({ sector: "base\\worlds\\x\\exterior_1_2_0_0.streamingsector", entry: 7 });
    assert.equal(none.opened, false, "no REDcode window: not opened, with why");
    assert.match(none.why, /No REDcode window/);
    rs.publishProject(ref("MineFirst"), true);
    const opened = [];
    const mine = rs.watchOpenRequests((r) => opened.push(["mine", r.sector, r.entry]), { focused: () => false, hasProject: () => true });
    const bare = rs.watchOpenRequests((r) => opened.push(["bare", r.sector, r.entry]), { focused: () => true, hasProject: () => false });
    const took = await svc.openSector("base/worlds/x/exterior_1_2_0_0.streamingsector", 7);
    assert.equal(took.opened, true);
    assert.equal(took.window, process.pid);
    await new Promise((r) => setTimeout(r, 1500));
    assert.deepEqual(opened, [["mine", "base\\worlds\\x\\exterior_1_2_0_0.streamingsector", 7]], "once, by the window last used with a project; slashes made backslashes");
    await assert.rejects(svc.openSector({ sector: "base\\x.mesh" }), /streamingsector/);
    await assert.rejects(svc.openSector({ sector: "base\\x.streamingsector", entry: -1 }), /node data index/);
    mine.dispose();
    bare.dispose();

    // A claim read in the moment between its making and its process id (H5 of the Sector Tools test read window 0).
    const stateDir = path.join(local, "REDcode");
    const slow = svc.openSector("base\\worlds\\x\\exterior_1_2_0_0.streamingsector", 3);
    let req;
    for (let i = 0; i < 40 && !req; i++) {
      await new Promise((r) => setTimeout(r, 50));
      try {
        req = JSON.parse(fs.readFileSync(path.join(stateDir, "open-request.json"), "utf8"));
      } catch {
        // Not written yet.
      }
    }
    assert.ok(req, "the request is written");
    const slowClaim = path.join(stateDir, `open-${req.id}.claim`);
    fs.writeFileSync(slowClaim, "", { flag: "wx" });
    await new Promise((r) => setTimeout(r, 500));
    fs.writeFileSync(slowClaim, "4242");
    assert.deepEqual(await slow, { opened: true, window: 4242 }, "an empty claim is taken, and its process id read once written");

    // The MCP server's game tools: the tab asked for through a file, and the player's values kept.
    const gr = require("../dist/gameRun.js");
    assert.equal(await gr.askTab(600), false, "no REDcode window: the caller starts the game itself");
    let ran = 0;
    const first = gr.watchTabRequests(() => ran++, () => true);
    const second = gr.watchTabRequests(() => ran++, () => false);
    assert.equal(await gr.askTab(3000), true, "a window takes the request");
    await new Promise((r) => setTimeout(r, 900));
    assert.equal(ran, 1, "one window only, the focused one");
    first.dispose();
    second.dispose();
  } finally {
    if (before === undefined) delete process.env.LOCALAPPDATA;
    else process.env.LOCALAPPDATA = before;
  }
});

// ---- REDcode: Open Sector Here's choice (docs/design/sector-layers.md, L4) ----

await check("Open Sector Here: the interior V is inside, else the nearest level 0 exterior; the nearest thing with a resource", async () => {
  const sh = require("../dist/sectorHere.js");
  const box = (min, max) => ({ min, max });
  const item = (index, position, extra = {}) => ({ index, kind: "worldMeshNode", resource: "base\\m.mesh", transform: { position }, ...extra });
  const sectors = {
    "int_big.streamingsector": { kind: "interior", level: 0, box: box([-500, -500, -100], [500, 500, 100]), items: [item(0, [200, 200, 0]), item(1, [250, 260, 5])] },
    "int_small.streamingsector": { kind: "interior", level: 0, box: box([-50, -50, -10], [50, 50, 10]), items: [item(0, [20, 20, 0]), item(1, [30, 30, 3])] },
    "ext_a_0.streamingsector": { kind: "exterior", level: 0, box: box([-10, -10, -50], [118, 118, 50]), items: [item(0, [3, 0, 0], { resource: null }), item(1, [6, 0, 0]), item(2, [40, 0, 0], { instances: [{ position: [1, 1, 0] }] })] },
    "ext_b_0.streamingsector": { kind: "exterior", level: 0, box: box([-140, -140, -50], [10, 10, 50]), items: [item(0, [0, 0, 0])] },
    "ext_a_1.streamingsector": { kind: "exterior", level: 1, box: box([-300, -300, -50], [300, 300, 50]), items: [] },
  };
  const calls = [];
  const call = async (method, params) => {
    calls.push(method);
    if (method === "sector.find") return { sectors: Object.entries(sectors).map(([path, s]) => ({ path, kind: s.kind, level: s.level, box: s.box })) };
    if (method === "sector.nodes") return { items: sectors[params.path].items };
    throw new Error(method);
  };
  // Outside both interiors' things: the exterior whose middle is nearest across the ground (a, at 54,54, not b at -65,-65).
  const out = await sh.sectorHere(call, [0, 0, 0]);
  assert.equal(out.sector, "ext_a_0.streamingsector");
  assert.equal(out.kind, "exterior");
  assert.equal(out.entry, 2, "an instanced copy at 1.4 m beats a mesh at 6 m; the thing with no resource at 3 m is not picked");
  // Inside the small interior's things (20..30): it wins over the big one, which is read only when the small one does not hold V.
  calls.length = 0;
  const inside = await sh.sectorHere(call, [24, 24, 1]);
  assert.deepEqual([inside.sector, inside.kind, inside.entry], ["int_small.streamingsector", "interior", 0]);
  assert.deepEqual(calls, ["sector.find", "sector.nodes"], "the smallest interior first, and only it");
  // Two metres above the things still counts (V's head), three does not.
  assert.equal((await sh.sectorHere(call, [24, 24, 4.9])).kind, "interior");
  assert.equal((await sh.sectorHere(call, [24, 24, 6])).kind, "exterior");
  await assert.rejects(sh.sectorHere(async () => ({ sectors: [] }), [0, 0, 0]), /No sector of the game's holds V's place/);
});

await check("The same thing in another copy of a sector: by kind, resource and place, whatever its number", async () => {
  const sh = require("../dist/sectorHere.js");
  const item = (index, resource, position, rotation = [0, 0, 0, 1]) => ({ index, kind: "worldMeshNode", resource, transform: { position, rotation } });
  const game = [item(0, "a.mesh", [1, 0, 0]), item(1, "fence.mesh", [5, 0, 0]), item(2, "fence.mesh", [5, 0, 0], [0, 0, 1, 0]), item(3, "Sign.mesh", [9, 0, 0])];
  const old = [item(0, "a.mesh", [1, 0, 0]), item(1, "sign.mesh", [9, 0, 0.001]), item(2, "fence.mesh", [5, 0, 0], [0, 0, -1, 0]), item(3, "fence.mesh", [5, 0, 0])];
  assert.equal(sh.sameThing(game, old, 3), 1, "reordered");
  assert.equal(sh.sameThing(game, old, 0), 0);
  assert.equal(sh.sameThing(game, old, 1), 3, "two in one place: the one turned the same way");
  assert.equal(sh.sameThing(game, old, 2), 2, "a quaternion and its negative are one turn");
  assert.equal(sh.sameThing(game, old.slice(2), 3), undefined, "not in the copy");
  const asked = [];
  const call = async (method, params) => (asked.push([method, params.root]), { items: params.root ? old : game });
  assert.equal(await sh.entryInCopy(call, "x.streamingsector", undefined, "c:\\p\\source\\archive", 3), 1);
  assert.deepEqual(asked, [["sector.nodes", undefined], ["sector.nodes", "c:\\p\\source\\archive"]]);
});

await check("Old sector copies: the same things in another order is another build; edits, removals and additions are not", async () => {
  const sc = require("../dist/sectorCopies.js");
  const item = (resource, x) => ({ index: 0, kind: "worldMeshNode", resource, transform: { position: [x, 0, 0], scale: [1, 1, 1] } });
  const game = [item("a.mesh", 1), item("b.mesh", 2), item("c.mesh", 3), item("d.mesh", 4)];
  const old = (own) => sc.madeFromAnotherBuild(game, own);
  assert.equal(old(game), false);
  assert.equal(old([game[0], item("b.mesh", 20), game[2], game[3]]), false, "one moved by the modder");
  assert.equal(old([game[0], game[2], game[3]]), false, "one taken out");
  assert.equal(old([game[0], game[1], item("new.mesh", 9), game[2], game[3]]), false, "one added");
  assert.equal(old([game[0], game[2], game[1], game[3]]), true, "two the other way round");
  const twins = [item("t.mesh", 5), item("t.mesh", 5)];
  assert.equal(sc.madeFromAnotherBuild([...twins, game[0]], [twins[0], game[0], twins[1]]), false, "equal things cannot say");
});

await check("Old sector copies: what differs, past the cook's own numbers and the order inside a cooked node", async () => {
  const sc = require("../dist/sectorCopies.js");
  const path = (p) => ({ DepotPath: { $type: "ResourcePath", $storage: "string", $value: p } });
  const sector = (inner, entries, extra = {}) => ({
    Data: {
      RootChunk: {
        nodes: [
          { HandleId: "1", Data: { $type: "worldCookedStaticMeshNode", buffer: { BufferId: "4", Data: { InnerNodes: inner.map((p) => ({ mesh: path(p) })) } } } },
          { HandleId: "2", Data: { $type: "worldAmbientAreaNode", ...extra } },
        ],
        nodeData: { Data: entries },
      },
    },
  });
  const e = (nodeIdx, instanceIndex, x, patchedNode, more = {}) => ({ nodeIdx: String(nodeIdx), instanceIndex, patchedNode: { $value: patchedNode }, transform: { X: x }, ...more });
  const game = sc.sectorThings(sector(["base\\a.mesh", "base\\sign.mesh"], [e(0, 0, 1, "11"), e(0, 1, 2, "12"), e(1, 4294967295, 3, "13", { streamingDistance: 18 })]));
  const own = sc.sectorThings(sector(["base\\sign.mesh", "base\\a.mesh"], [e(0, 0, 2, "91"), e(0, 1, 1, "92"), e(1, 4294967295, 3, "93", { streamingDistance: 18 })]));
  const same = sc.compareCopies(game, own);
  assert.deepEqual([same.moved, same.onlyOwn.length, same.onlyGame.length], [2, 0, 0]);
  assert.equal(game[1].label, "worldCookedStaticMeshNode sign.mesh");
  const edited = sc.sectorThings(sector(["base\\sign.mesh", "base\\a.mesh"], [e(0, 0, 2, "91"), e(0, 1, 1, "92"), e(1, 4294967295, 3, "93", { streamingDistance: 90 })]));
  const d = sc.compareCopies(game, edited);
  assert.deepEqual([d.moved, d.onlyOwn.map((t) => t.entry), d.onlyGame.map((t) => t.entry)], [2, [2], [2]]);
  const text = sc.differencesText("x.streamingsector", "Mine", d);
  assert.match(text, /Only in Mine's copy[^\n]*: 1\n  #2  worldAmbientAreaNode/);
  const at = sc.backupFor("c:\\p", "c:\\p\\source\\archive\\x.streamingsector", new Date(2026, 11, 16, 18, 5, 9));
  assert.ok(at.replace(/\\/g, "/").endsWith(".redcode/backup/sectors/x.20261216-180509.streamingsector"), at);
});

// ---- The world view's host half (packages/world-view, docs/design/sector-view.md) ----

const wv = require("../dist/worldViewHost.js");
const closeTo = (a, b, eps = 1e-4) => Math.abs(a - b) < eps;

await check("world view: a game transform becomes the glTF-axes matrix three.js would make", async () => {
  const THREE = await import("three");
  // The game is Z up; glTF Y up: (x, y, z) to (x, z, -y), as WolvenKit exports meshes.
  const C = new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1);
  const cases = [
    { p: [-1364.18, 448.63, 8.97], q: [0.3767, 0.5837, -0.6044, -0.39], s: [1, 1, 1] },
    { p: [10, 20, 30], q: [0, 0, 0.7071068, 0.7071068], s: [2.13, 0.86, 0.07] },
    { p: [0, 0, 0], q: [0, 0, 0, 1], s: [0.52, 0.52, 0.52] },
  ];
  for (const c of cases) {
    const q = new THREE.Quaternion(...c.q).normalize();
    const game = new THREE.Matrix4().compose(new THREE.Vector3(...c.p), q, new THREE.Vector3(...c.s));
    const expected = C.clone().multiply(game).multiply(C.clone().invert()).toArray();
    const got = wv.transformToGltf(c.p, c.q, c.s);
    got.forEach((v, i) => assert.ok(closeTo(v, expected[i]), `element ${i}: ${v} against ${expected[i]}`));
  }
  assert.deepEqual(wv.toGltf([1, 2, 3]), [1, 3, -2]);
  assert.deepEqual(wv.toGame(wv.toGltf([1, 2, 3])), [1, 2, 3]);
  assert.deepEqual(wv.boxToGltf({ min: [0, 1, 2], max: [3, 4, 5] }), { min: [0, 2, -4], max: [3, 5, -1] });
});

await check("world view: stand-in meshes for distance are marked, by class and by what the sector says", () => {
  const t = { position: [0, 0, 0], rotation: [0, 0, 0, 1], scale: [1, 1, 1] };
  const items = [
    ["worldCookedGenericProxyMeshNode", { near: 18, far: 217 }, true],
    ["worldCookedGenericProxyMeshNode", { near: 0, far: 217 }, undefined, "nothing takes its place up close"],
    ["worldEntityProxyMeshNode", { near: 0 }, true, "the entity does"],
    ["worldRoadProxyMeshNode", undefined, true, "a REDbridge that gives no distances"],
    ["worldMeshNode", { near: 0, far: 90 }, undefined],
  ].map(([kind, hide, proxy, why], index) => ({ index, node: 0, kind, resource: "base\\a.mesh", transform: t, ...(hide ? { hide } : {}), proxy, why }));
  const got = wv.itemsToBatches("base\\x.streamingsector", items).meshes.get("base\\a.mesh").placements;
  for (const [i, x] of items.entries()) assert.equal(got[i].proxy, x.proxy, `${x.kind}: ${x.why ?? ""}`);
});

await check("world view: a sector's items become one batch per mesh, a placement per copy, and markers", () => {
  const S = "base\\worlds\\x.streamingsector";
  const t = (x) => ({ position: [x, 0, 0], rotation: [0, 0, 0, 1], scale: [1, 1, 1] });
  const items = [
    { index: 3, node: 1, kind: "worldCookedStaticMeshNode", resource: "base\\a\\Vent.mesh", transform: t(1), streaming: { primary: 22 } },
    { index: 4, node: 2, kind: "worldInstancedMeshNode", resource: "base\\a\\vent.mesh", transform: t(0), instances: [t(5), t(6)], streaming: { primary: 30 } },
    { index: 5, node: 3, kind: "worldEntityNode", resource: "base\\gameplay\\junk.ent", transform: t(7), bounds: null },
    { index: 6, node: 4, kind: "worldCookedCollisionNode", resource: null, transform: t(8), bounds: { min: [0, 0, 0], max: [1, 2, 3] } },
    { index: 7, node: 5, kind: "worldCookedStaticDecalNode", resource: "base\\d\\dirt.mi", transform: t(9) },
  ];
  const { meshes, markers } = wv.itemsToBatches(S, items);
  assert.equal(meshes.size, 1, "the same mesh in two spellings is one batch");
  const batch = meshes.get("base\\a\\vent.mesh");
  assert.equal(batch.mesh, "base\\a\\Vent.mesh", "the first spelling is kept");
  assert.deepEqual(batch.placements.map((p) => p.id), [`${S}#3`, `${S}#4.0`, `${S}#4.1`]);
  assert.deepEqual(batch.placements.map((p) => p.range), [22, 30, 30]);
  assert.deepEqual(batch.placements[1].matrix.slice(12, 15), [5, 0, -0], "a copy's own place, in glTF axes");
  assert.deepEqual(markers.map((m) => [m.id.split("#")[1], m.kind]), [["5", "entity"], ["6", "collision"], ["7", "decal"]]);
  assert.deepEqual(markers[1].box, { min: [0, 0, -2], max: [1, 3, -0] });
  assert.equal(wv.itemsToBatches(S, items, ["worldEntityNode"]).meshes.size, 0, "kinds filter the classes");
  const looked = wv.itemsToBatches(S, [{ ...items[1], appearance: "rusty" }]).meshes.get("base\\a\\vent.mesh");
  assert.deepEqual(looked.placements.map((p) => p.appearance), ["rusty", "rusty"], "each copy carries its node's appearance");
});

await check("world view: a mesh's material names are read once, kept beside its export, and found by appearance", async () => {
  const cache = path.join(tmp, "wvmaterials");
  const calls = [];
  const bridge = {
    async request(method, params) {
      calls.push(method);
      if (method === "archive.extract") {
        fs.mkdirSync(path.dirname(params.outFile), { recursive: true });
        fs.writeFileSync(params.outFile, "mesh");
        return {};
      }
      if (method === "cr2w.open") return { doc: "d1" };
      if (method === "cr2w.getNode") return { total: 2, children: [{}, {}] };
      if (method === "cr2w.getNodes")
        return [
          { value: { $value: "default" } },
          { children: [{ value: { $value: "concrete" } }, { value: { $value: "glass" } }] },
          { value: { $value: "Rusty" } },
          { children: [{ value: { $value: "rust" } }, { value: { $value: "glass" } }] },
        ];
      if (method === "cr2w.close") return {};
      throw new Error(`unexpected ${method}`);
    },
  };
  const list = await wv.meshMaterials(bridge, cache, "m\\wall.mesh");
  assert.deepEqual(list, [{ name: "default", chunkMaterials: ["concrete", "glass"] }, { name: "Rusty", chunkMaterials: ["rust", "glass"] }]);
  // A game mesh opens from the game's archives by its path: no copy at a long cache path (EDGEweb's O1-R4, 2026-12-06).
  assert.deepEqual(calls, ["cr2w.open", "cr2w.getNode", "cr2w.getNodes", "cr2w.close"]);
  assert.deepEqual(await wv.meshMaterials(bridge, cache, "m\\wall.mesh"), list, "the second read comes from the cache");
  assert.equal(calls.length, 4, "and asks the bridge nothing");
  assert.equal(wv.appearanceOf(list, "rusty").name, "Rusty", "by name, ignoring case");
  assert.equal(wv.appearanceOf(list, "missing").name, "default", "else the first");
  assert.equal(wv.appearanceOf(list, undefined).name, "default");
});

await check("world view: the loader exports each mesh once, cached first, and unloads what leaves the list", async () => {
  const cache = path.join(tmp, "wvcache");
  const calls = [];
  const sectors = {
    "s\\one.streamingsector": [
      { index: 0, node: 0, kind: "worldCookedStaticMeshNode", resource: "m\\shared.mesh", transform: { position: [0, 0, 0], rotation: [0, 0, 0, 1] } },
      { index: 1, node: 1, kind: "worldCookedStaticMeshNode", resource: "m\\cached.mesh", transform: { position: [1, 0, 0], rotation: [0, 0, 0, 1] } },
    ],
    "s\\two.streamingsector": [{ index: 0, node: 0, kind: "worldCookedStaticMeshNode", resource: "m\\shared.mesh", transform: { position: [2, 0, 0], rotation: [0, 0, 0, 1] } }],
  };
  // One mesh is in the cache already.
  const cached = wv.meshGlbPath(cache, "m\\cached.mesh");
  fs.mkdirSync(path.dirname(cached), { recursive: true });
  fs.writeFileSync(cached, "glb");
  const bridge = {
    async request(method, params) {
      calls.push(method);
      if (method === "sector.nodes") return { items: sectors[params.path] };
      if (method === "archive.extract") {
        fs.mkdirSync(path.dirname(params.outFile), { recursive: true });
        fs.writeFileSync(params.outFile, "mesh");
        return {};
      }
      if (method === "project.export") {
        const out = path.join(params.rawDir, path.relative(params.archiveDir, params.file)).replace(/\.mesh$/i, ".glb");
        fs.mkdirSync(path.dirname(out), { recursive: true });
        fs.writeFileSync(out, "glb");
        return { ok: true };
      }
      throw new Error(`unexpected ${method}`);
    },
  };
  const got = [];
  const unloaded = [];
  const loader = wv.createSectorLoader(bridge, { cacheDir: cache, onMesh: (m) => got.push(`${m.sector}|${m.mesh}`), onMarkers: () => undefined, onUnload: (s) => unloaded.push(s) });
  const r = await loader.set(["s\\one.streamingsector", "s\\two.streamingsector"]);
  assert.deepEqual(r.skipped, []);
  assert.equal(got[0], "s\\one.streamingsector|m\\cached.mesh", "the cached mesh is handed over first");
  assert.equal(got.length, 3, "each sector gets its own placements of the shared mesh");
  assert.equal(calls.filter((c) => c === "project.export").length, 1, "the shared mesh is exported once");
  await loader.set(["s\\two.streamingsector"]);
  assert.deepEqual(unloaded, ["s\\one.streamingsector"]);
  assert.equal(calls.filter((c) => c === "sector.nodes").length, 2, "a sector still in the list is not read again");
});

await check("world view: a load cut short by a second one still sends every mesh (sector view, 2026-11-20)", async () => {
  // Two views mounted at once both asked the one loader: the second set found the sector loaded and sent nothing.
  const cache = path.join(tmp, "wvcache2");
  const sector = "s\\three.streamingsector";
  const items = [0, 1, 2].map((i) => ({ index: i, node: i, kind: "worldCookedStaticMeshNode", resource: `m\\part${i}.mesh`, transform: { position: [i, 0, 0], rotation: [0, 0, 0, 1] } }));
  const bridge = {
    async request(method, params) {
      if (method === "sector.nodes") return { items };
      if (method === "archive.extract") {
        fs.mkdirSync(path.dirname(params.outFile), { recursive: true });
        fs.writeFileSync(params.outFile, "mesh");
        return {};
      }
      if (method === "project.export") {
        await new Promise((r) => setTimeout(r, 5));
        const out = path.join(params.rawDir, path.relative(params.archiveDir, params.file)).replace(/\.mesh$/i, ".glb");
        fs.mkdirSync(path.dirname(out), { recursive: true });
        fs.writeFileSync(out, "glb");
        return { ok: true };
      }
      throw new Error(`unexpected ${method}`);
    },
  };
  const got = [];
  const markers = [];
  const loader = wv.createSectorLoader(bridge, { cacheDir: cache, onMesh: (m) => got.push(m.mesh), onMarkers: (s) => markers.push(s), onUnload: () => undefined });
  const first = loader.set([sector]);
  await new Promise((r) => setTimeout(r, 1));
  const second = loader.set([sector]);
  await first;
  await second;
  assert.deepEqual([...new Set(got)].sort(), ["m\\part0.mesh", "m\\part1.mesh", "m\\part2.mesh"], "every mesh reaches the page");
  got.length = 0;
  await loader.set([sector]);
  assert.deepEqual(got, [], "once complete, the same list sends nothing again");
});

await check("world view: the cache folder for a game stamp is a name Windows accepts", () => {
  const ec = require("../dist/exportCache.js");
  const stamp = ec.gameStamp("E:\\SteamLibrary\\steamapps\\common\\Cyberpunk 2077");
  const folder = ec.stampFolder(stamp);
  assert.match(folder, /^[0-9a-f]{12}$/);
  assert.equal(ec.stampFolder(stamp), folder, "the same stamp, the same folder");
  assert.notEqual(ec.stampFolder(stamp + "x"), folder, "another game version, another folder");
  const dir = path.join(tmp, "stampdir", folder, "archive", "base");
  fs.mkdirSync(dir, { recursive: true });
  assert.ok(fs.existsSync(dir));
});

await check("world view: reading several sectors says how far it is, before the exports", async () => {
  const bridge = {
    async request(method) {
      if (method === "sector.nodes") return { items: [] };
      throw new Error(`unexpected ${method}`);
    },
  };
  const seen = [];
  const loader = wv.createSectorLoader(bridge, { cacheDir: path.join(tmp, "wvcache3"), onMesh: () => undefined, onMarkers: () => undefined, onUnload: () => undefined, onProgress: (p) => seen.push(`${p.phase}:${p.done}/${p.total}`) });
  await loader.set(["s\\a.streamingsector", "s\\b.streamingsector", "s\\c.streamingsector"]);
  assert.deepEqual(seen, ["reading:0/3", "reading:1/3", "reading:2/3", "exporting:0/0"]);
  seen.length = 0;
  await loader.set(["s\\a.streamingsector"]);
  assert.deepEqual(seen, ["exporting:0/0"], "one sector, or none left to read: no reading steps");
});

await check("world view: of the meshes that give no .glb, an occluder is told apart from a thing that is missing", async () => {
  const transform = { position: [0, 0, 0], rotation: [0, 0, 0, 1], scale: [1, 1, 1] };
  const item = (index, kind) => ({ index, node: index, kind, resource: "engine\\plane.mesh", transform });
  const bridge = {
    async request(method) {
      if (method === "sector.nodes") return { items: [item(0, "worldStaticOccluderMeshNode"), item(1, "worldMeshNode")] };
      throw new Error("WolvenKit wrote no .glb");
    },
  };
  const loader = wv.createSectorLoader(bridge, { cacheDir: path.join(tmp, "wvcache-occ"), onMesh: () => undefined, onMarkers: () => undefined, onUnload: () => undefined });
  const { skipped } = await loader.set(["s\\a.streamingsector"]);
  assert.deepEqual(skipped.map((x) => [x.id, x.helper]), [["s\\a.streamingsector#0", true], ["s\\a.streamingsector#1", undefined]]);
});

// ---- Keys (REDcode issue #33, K4b; docs/design/keys.md) ----

await check("keys: service ids, the store's folder, consent names and REDbridge's refusals", () => {
  const k = require("../dist/keys.js");
  assert.equal(k.checkServiceId("openai"), undefined);
  assert.equal(k.checkServiceId("my-tool-2"), undefined);
  assert.match(k.checkServiceId("OpenAI"), /Lowercase/);
  assert.match(k.checkServiceId("a".repeat(41)), /at most 40/);
  assert.match(k.checkServiceId(""), /Type/);
  assert.equal(k.keysFolder({ EDGEMODDERS_KEYS_DIR: "D:\\k" }), "D:\\k");
  assert.equal(k.keysFolder({ APPDATA: "C:\\Users\\x\\AppData\\Roaming" }), path.join("C:\\Users\\x\\AppData\\Roaming", "Edgemodders", "keys"));
  assert.equal(k.consentKey(" EDGEhack ", "openai"), k.consentKey("edgehack", "openai"), "a caller is the same whatever its case");
  assert.match(k.keyError(new Error("No method by the name 'keys.list' is found.")).message, /REDbridge 0\.18\.0/);
  assert.match(k.keyError(new Error("REDbridge's key methods are off")).message, /Restart REDbridge/);
  assert.equal(k.keyError(new Error("A key has no spaces")).message, "A key has no spaces");
});

await check("keys: the view's lines say where a key comes from and who reads it, never the key", () => {
  const k = require("../dist/keys.js");
  const base = { service: "openai", name: "OpenAI", env: "OPENAI_API_KEY", unreadable: false, usedBy: [] };
  assert.equal(k.describeKey({ ...base, set: false, source: null }).description, "not set");
  const file = k.describeKey({ ...base, set: true, source: "file", last4: "abcd", updated: "2026-11-20T10:00:00Z", usedBy: [{ tool: "edgehack", at: "x" }, { tool: "rednode", at: "y" }] });
  assert.equal(file.description, "…abcd · used by edgehack, rednode");
  assert.match(file.tooltip, /saved 2026-11-20/);
  assert.match(k.describeKey({ ...base, set: true, source: "env", last4: "wxyz" }).description, /from OPENAI_API_KEY/);
  assert.match(k.describeKey({ ...base, set: true, source: "file", unreadable: true }).description, /can't be read/);
});

await check("keys: status tells no key from a no, and never holds the key", () => {
  const k = require("../dist/keys.js");
  const info = { service: "tripo", name: "Tripo", set: true, source: "file", env: "TRIPO_API_KEY", last4: "abcd", unreadable: false, usedBy: [] };
  assert.deepEqual(k.keyStatus(info, "deny"), { service: "tripo", set: true, source: "file", unreadable: false, access: "denied" });
  assert.equal(k.keyStatus(info, "allow").access, "allowed");
  assert.equal(k.keyStatus({ ...info, set: false, source: null, last4: null }, undefined).access, "unasked");
  assert.equal(k.keyStatus({ ...info, set: false, source: null }, undefined).set, false);
  assert.ok(!("last4" in k.keyStatus(info, "allow")), "not even the last four characters");
});

await check("keys: one key's tool permissions are forgotten, the others' kept", () => {
  const k = require("../dist/keys.js");
  const consent = { "edgehack|openai": "allow", "edgemat|openai": "deny", "edgemat|gemini": "allow", "edgefab|tripo": "deny", "x|openai-2": "allow" };
  assert.deepEqual(k.answersFor(consent, "openai"), [{ caller: "edgehack", answer: "allow" }, { caller: "edgemat", answer: "deny" }]);
  assert.deepEqual(k.withoutService(consent, "openai"), { "edgemat|gemini": "allow", "edgefab|tripo": "deny", "x|openai-2": "allow" }, "a service whose id only starts the same is kept");
  assert.deepEqual(k.answersFor(consent, "anthropic"), []);
});

await check("keys: only REDcode's own key code reaches keys.*; request() refuses them", async () => {
  const k = require("../dist/keys.js");
  const client = new k.BridgeClient({ exe: "none" });
  await assert.rejects(() => client.request("keys.get", { service: "openai" }), /not open to other callers/);
  await assert.rejects(() => client.request("KEYS.list"), /not open to other callers/);
  await assert.rejects(() => client[k.KeyAccess]("archive.search"), /Not a key store method/);
  // The calls go through the symbol: a stand-in bridge answers them.
  const seen = [];
  const fake = { running: true, [k.KeyAccess]: async (method, params) => { seen.push(`${method} ${JSON.stringify(params ?? {})}`); return method === "keys.delete" ? true : { service: params?.service }; } };
  await k.keyInfo(fake, "openai");
  await k.getKey(fake, "openai", "EDGEhack");
  await k.setKey(fake, "openai", "sk-test");
  assert.equal(await k.deleteKey(fake, "openai"), true);
  assert.deepEqual(seen, ['keys.info {"service":"openai"}', 'keys.get {"service":"openai","tool":"EDGEhack"}', 'keys.set {"service":"openai","key":"sk-test"}', 'keys.delete {"service":"openai"}']);
  await assert.rejects(() => k.listKeys({ running: false }), /needs REDbridge running/);
});

await check("REDbridge client: an idle process is ended and the next call starts it again; a call or an open document keeps it", async () => {
  const { BridgeClient } = require("../dist/bridgeClient.js");
  const make = (idleMs) => {
    const c = new BridgeClient({ exe: "none", idleMs });
    const seen = { starts: 0, kills: 0, asked: [], hold: undefined };
    c.spawnBridge = function () {
      seen.starts++;
      this.stopping = false;
      this.process = { exitCode: null, kill: () => seen.kills++ };
      this.connection = { dispose() {}, sendRequest: async (method, params) => { seen.asked.push(`${seen.starts} ${method}`); await seen.hold; if (method === "bad") throw new Error("no"); return method === "cr2w.open" ? { doc: "d1" } : params; } };
    };
    c.start();
    return [c, seen];
  };
  const after = (ms) => new Promise((r) => setTimeout(r, ms));
  const [c, seen] = make(40);
  c.start();
  assert.equal(seen.starts, 1, "started once");
  await after(90);
  assert.deepEqual([seen.kills, c.running], [1, true], "ended when idle, and still there for callers");
  assert.deepEqual(await c.request("a", { x: 1 }), { x: 1 });
  assert.equal(seen.starts, 2);
  // A failed call counts as a call, and leaves nothing behind.
  await assert.rejects(c.request("bad"), /^Error: no$/);
  await after(90);
  assert.equal(seen.kills, 2);
  // The game folder a call loaded is loaded again by the new process, before the call that woke it.
  await c.load("G");
  await after(90);
  await c.request("b");
  assert.deepEqual(seen.asked.slice(-3), ["3 archive.load", "4 archive.load", "4 b"]);
  // An open document keeps it, a closed one lets it go; so does a long call.
  await c.openDocument({ file: "f" });
  await after(90);
  assert.equal(seen.kills, 3);
  let go;
  seen.hold = new Promise((r) => (go = r));
  const closing = c.closeDocument("d1");
  await after(90);
  assert.equal(seen.kills, 3);
  go();
  await closing;
  await after(90);
  assert.equal(seen.kills, 4);
  // stop() is an end: nothing wakes it.
  c.stop();
  assert.equal(c.running, false);
  await assert.rejects(c.request("a"), /not running/);
  const [d, kept] = make(undefined);
  await after(60);
  assert.equal(kept.kills, 0, "without idleMs it stays");
  // Stop REDbridge: at once, but not under a call, just after one when others ask, or with a document open.
  await d.request("a");
  assert.equal(d.free(5000), "busy", "used a moment ago");
  kept.hold = new Promise((r) => (go = r));
  const slow = d.request("slow");
  assert.equal(d.free(), "busy");
  go();
  await slow;
  await d.openDocument({ file: "f" });
  assert.equal(d.free(), "documents");
  await d.closeDocument("d1");
  assert.deepEqual([d.free(), d.free(), d.running, kept.kills], ["freed", "off", true, 1]);
  await d.request("a");
  assert.equal(kept.starts, 2, "the next call starts it again");
  d.stop();
  assert.equal(d.free(), "off");
  // A window that only took a new REDbridge's path: nothing runs until a call, which says so once and asks after.
  d.startWhenNeeded();
  assert.deepEqual([kept.starts, d.running, d.free()], [2, true, "off"]);
  const order = [];
  d.once("woken", () => { order.push("woken"); void d.info(); });
  await d.request("tree");
  assert.deepEqual([kept.starts, order, kept.asked.slice(-2)], [3, ["woken"], ["3 bridge.info", "3 tree"]], "the window greets it before the call that woke it");
  d.startWhenNeeded();
  await d.request("tree");
  assert.equal(kept.starts, 3, "one that runs is left alone");
  d.startWhenNeeded();
  d.stop();
  assert.equal(d.running, false);
});

// ---- Animations A3: synced sets (docs/design/animation.md) ----

const as = require("../dist/animsSet.js");
const yawQ = (deg) => [0, Math.sin((deg * Math.PI) / 360), 0, Math.cos((deg * Math.PI) / 360)];
const near = (a, b, eps = 1e-4) => Math.abs(a - b) < eps;

await check("synced sets: names, members, alternatives and the opened clip first", () => {
  assert.deepEqual(as.syncedName("synced__q001_00c_trauma_arrives_soldiers__land_v1__av"), { moment: "q001_00c_trauma_arrives_soldiers__land_v1", role: "av" });
  assert.equal(as.syncedName("q001_00c_trauma_av_idle__02"), undefined, "not synced");
  assert.equal(as.syncedName("synced__only"), undefined, "no role");
  const files = [
    { path: "d\\syringe.anims", rig: "syringe.rig", clips: [{ name: "synced__inj__syringe", duration: 16, buffer: "compressed" }, { name: "synced__other__syringe", duration: 2 }] },
    { path: "d\\player_male.anims", rig: "man.rig", clips: [{ name: "synced__inj__fpp", duration: 17, buffer: "simd" }] },
    { path: "d\\player_female.anims", rig: "woman.rig", clips: [{ name: "synced__inj__fpp", duration: 17, buffer: "simd" }] },
    { path: "d\\big.anims", rig: "big.rig", clips: [{ name: "synced__inj__jackie", duration: 6.7 }, { name: "idle", duration: 1 }] },
  ];
  const ms = as.setMembers(files, { file: "D\\SYRINGE.anims", clip: "synced__inj__syringe" });
  assert.deepEqual(ms.map((m) => m.role), ["syringe", "fpp", "fpp", "jackie"], "the opened clip first, then by role");
  assert.equal(ms[0].self, true);
  assert.deepEqual(ms.filter((m) => m.role === "fpp").map((m) => [m.file, m.alternatives, m.active]), [["d\\player_female.anims", 1, false], ["d\\player_male.anims", 1, true]], "the first file of a role shows, the other is its alternative");
  assert.equal(ms.find((m) => m.role === "jackie").buffer, "");
  assert.equal(ms[1].buffer, "simd");
  assert.deepEqual(as.setMembers(files, { file: "d\\syringe.anims", clip: "idle" }), [], "not a synced clip");
  assert.deepEqual(as.setMembers(files, { file: "d\\elsewhere.anims", clip: "synced__inj__syringe" }), [], "the opened clip must be among the files");
});

await check("synced sets: rigid transforms compose, invert and become a column-major matrix", () => {
  const a = { p: [1, 2, 3], q: yawQ(90) };
  const b = { p: [0, 0, 1], q: yawQ(30) };
  const ab = as.mul(a, b);
  // A 90 degree turn about +Y takes +Z to +X.
  assert.ok(near(ab.p[0], 2) && near(ab.p[1], 2) && near(ab.p[2], 3), JSON.stringify(ab.p));
  assert.ok(near(as.angleBetween(ab.q, yawQ(120)), 0, 1e-6));
  const back = as.mul(ab, as.inv(b));
  assert.ok(back.p.every((v, i) => near(v, a.p[i])) && near(as.angleBetween(back.q, a.q), 0, 1e-6));
  const m = as.toMatrix({ p: [5, 6, 7], q: yawQ(90) });
  assert.deepEqual(m.slice(12), [5, 6, 7, 1]);
  assert.ok(near(m[8], 1) && near(m[2], -1), "the third column is where +Z goes: +X");
});

await check("synced sets: a track places its partner, from either side, at the same spot all through", () => {
  // Member 0 walks along +Z, member 1 stands still. Their true placements: 0 at the origin, 1 at (4, 0, -2) turned 45 degrees.
  const W1 = { p: [4, 0, -2], q: yawQ(45) };
  const root0 = (t) => ({ p: [0, 0, t], q: yawQ(10 * t) });
  const root1 = () => ({ p: [0, 0, 0], q: [0, 0, 0, 1] });
  // A track is the partner's Root seen from this member's Root: T_01 = root0^-1 . W1 . root1, and T_10 its inverse.
  const t01 = (t) => as.mul(as.mul(as.inv(root0(t)), W1), root1(t));
  const t10 = (t) => as.inv(t01(t));
  for (const [label, members] of [
    ["the placed member's track", [{ id: 0, duration: 4, root: root0, tracks: [{ name: "syncTrajectory", at: t01 }] }, { id: 1, duration: 4, root: root1, tracks: [] }]],
    ["the other's track, reversed", [{ id: 0, duration: 4, root: root0, tracks: [] }, { id: 1, duration: 4, root: root1, tracks: [{ name: "syncTrajectory", at: t10 }] }]],
  ]) {
    const placed = as.solvePlacements(members, 0);
    const p = placed.get(1);
    assert.ok(p, `${label}: placed`);
    assert.ok(p.placement.p.every((v, i) => near(v, W1.p[i], 1e-3)) && near(as.angleBetween(p.placement.q, W1.q), 0, 1e-3), `${label}: ${JSON.stringify(p.placement)}`);
    assert.ok(p.spread < 1e-3, label);
  }
});

await check("synced sets: members moving in step are told apart by the track from the other side", () => {
  // Members 1 and 2 walk side by side, 1 m apart, 5 m in front of member 0, who stands still. Each has a track to
  // the anchor; the anchor has one track to each, in the order 2, 1.
  const walk = (t) => ({ p: [0, 0, t], q: [0, 0, 0, 1] });
  const still = () => ({ p: [0, 0, 0], q: [0, 0, 0, 1] });
  const W = [{ p: [0, 0, 0], q: [0, 0, 0, 1] }, { p: [0, 0, 5], q: [0, 0, 0, 1] }, { p: [1, 0, 5], q: [0, 0, 0, 1] }];
  const roots = [still, walk, walk];
  const rel = (from, to) => (t) => as.mul(as.mul(as.inv(as.mul(W[from], roots[from](t))), W[to]), roots[to](t));
  const members = [
    { id: 0, duration: 3, root: still, tracks: [{ name: "syncTrajectory", at: rel(0, 2) }, { name: "syncTrajectory1", at: rel(0, 1) }] },
    { id: 1, duration: 3, root: walk, tracks: [{ name: "syncTrajectory", at: rel(1, 0) }, { name: "syncTrajectory1", at: rel(1, 2) }] },
    { id: 2, duration: 3, root: walk, tracks: [{ name: "syncTrajectory", at: rel(2, 0) }, { name: "syncTrajectory1", at: rel(2, 1) }] },
  ];
  const placed = as.solvePlacements(members, 0);
  for (const id of [1, 2]) {
    const p = placed.get(id);
    assert.ok(p && p.placement.p.every((v, i) => near(v, W[id].p[i], 1e-3)), `member ${id} at ${JSON.stringify(p?.placement.p)}, not swapped`);
    assert.equal(p.ambiguous, false, `member ${id} is not ambiguous: a track from its side confirms it`);
  }
});

await check("synced sets: a member no track places stays out, and spline root keys in fractions are stretched to seconds", () => {
  const still = () => ({ p: [0, 0, 0], q: [0, 0, 0, 1] });
  const placed = as.solvePlacements([{ id: 0, duration: 2, root: still, tracks: [] }, { id: 1, duration: 2, root: still, tracks: [] }], 0);
  assert.deepEqual([...placed.keys()], [0]);
  assert.equal(as.solvePlacements([{ id: 1, duration: 2, root: still, tracks: [] }], 0).size, 0, "no anchor, no placements");
  const keys = { times: [0, 0.5, 1], values: [[0], [1], [2]] };
  assert.deepEqual(as.inSeconds(keys, 7.3).times, [0, 3.65, 7.3], "an older export's fractions of a 7.3 s clip");
  assert.equal(as.inSeconds({ times: [0, 3.6, 7.3], values: [[0], [1], [2]] }, 7.3).times[2], 7.3, "seconds stay seconds");
  assert.equal(as.inSeconds({ times: [0, 0.5, 1], values: [[0], [1], [2]] }, 1).times[2], 1, "a one-second clip is left alone");
  const tr = as.track({ times: [0, 2], values: [[0, 0, 0], [2, 0, 0]] }, { times: [0, 2], values: [[0, 0, 0, 1], yawQ(90)] });
  assert.ok(near(tr(1).p[0], 1) && near(as.angleBetween(tr(1).q, yawQ(45)), 0, 1e-6), "keys are interpolated, rotations along the shorter arc");
  assert.ok(near(tr(5).p[0], 2), "past the last key it holds");
});

await check("synced sets: the Root's keys are read from an exported .anims", () => {
  // A tiny GLB: nodes Armature > Root, one animation with Root's translation and rotation, 2 keys each.
  const floats = [0, 1, 0, 0, 0, 3, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1];
  const bin = Buffer.alloc(floats.length * 4);
  floats.forEach((f, i) => bin.writeFloatLE(f, i * 4));
  const json = {
    asset: { version: "2.0" },
    nodes: [{ name: "Armature", children: [1] }, { name: "Root" }],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 2, type: "SCALAR", max: [1] },
      { bufferView: 1, componentType: 5126, count: 2, type: "VEC3" },
      { bufferView: 2, componentType: 5126, count: 2, type: "VEC4" },
    ],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 8 }, { buffer: 0, byteOffset: 8, byteLength: 24 }, { buffer: 0, byteOffset: 32, byteLength: 32 }],
    buffers: [{ byteLength: bin.length }],
    animations: [{ name: "synced__m__a", samplers: [{ input: 0, output: 1 }, { input: 0, output: 2 }], channels: [{ sampler: 0, target: { node: 1, path: "translation" } }, { sampler: 1, target: { node: 1, path: "rotation" } }] }],
  };
  let text = Buffer.from(JSON.stringify(json));
  text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)]);
  const head = Buffer.alloc(12);
  head.write("glTF", 0, "latin1");
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(12 + 8 + text.length + 8 + bin.length, 8);
  const jh = Buffer.alloc(8);
  jh.writeUInt32LE(text.length, 0);
  jh.writeUInt32LE(0x4e4f534a, 4);
  const bh = Buffer.alloc(8);
  bh.writeUInt32LE(bin.length, 0);
  bh.writeUInt32LE(0x004e4942, 4);
  const file = write("a3/root.glb", Buffer.concat([head, jh, text, bh, bin]));
  const glb = require("../dist/animsGlb.js").readAnimsGlb(file);
  const k = as.rootKeys(glb, "synced__m__a");
  assert.deepEqual(k.translation.times, [0, 1]);
  assert.deepEqual(k.translation.values, [[0, 0, 0], [3, 0, 0]]);
  assert.deepEqual(k.rotation.values, [[0, 0, 0, 1], [0, 0, 0, 1]]);
  assert.deepEqual(as.rootKeys(glb, "no such clip"), {});
});

await check("new file: every type has what its kind needs, and the presets are complete", () => {
  for (const t of nf.NewFileTypes) {
    if (["atlas", "material", "empty"].includes(t.kind)) assert.ok(t.root, `${t.id} has a root class`);
    if (t.kind === "text") assert.ok(t.folder !== undefined, `${t.id} has a folder`);
    if (t.kind !== "copy") assert.match(t.ext, /^\./, `${t.id} has an extension`);
  }
  assert.deepEqual(nf.TexturePresets.map((p) => p.id), ["color", "normal", "mask", "ui"]);
  for (const p of nf.TexturePresets) for (const k of ["group", "compression", "rawFormat", "isGamma", "hasMipchain", "isStreamable"]) assert.ok(k in p.setup, `${p.id} sets ${k}`);
});

// Run Game in Tab: the game's window mode and resolution in UserSettings.json (dist/gameDisplay.js).
const gd = require("../dist/gameDisplay.js");
const settingsText = [
  "{",
  '    "version": 152,',
  '    "data": [',
  "        {",
  '            "group_name": "/video/display",',
  '            "options": [',
  "                {",
  '                    "name": "WindowMode",',
  '                    "type": "string_list",',
  '                    "is_dynamic": true,',
  '                    "value": "BorderlessWindowed",',
  '                    "index": 1',
  "                },",
  "                {",
  '                    "name": "Resolution",',
  '                    "type": "string_list",',
  '                    "is_dynamic": true,',
  '                    "value": "3840x2160",',
  '                    "index": 2',
  "                },",
  "                {",
  '                    "name": "HDRModes",',
  '                    "type": "string_list",',
  '                    "is_dynamic": true,',
  '                    "value": "None",',
  '                    "index": 0',
  "                }",
  "            ]",
  "        }",
  "    ]",
  "}",
].join("\r\n");
await check("game display: reads the window mode and resolution", () => {
  assert.deepEqual(gd.readDisplay(settingsText), { windowMode: { value: "BorderlessWindowed", index: 1 }, resolution: { value: "3840x2160", index: 2 } });
  assert.equal(gd.readDisplay('{"data":[]}'), undefined);
});
await check("game display: reads the Field of View setting (Eyes)", () => {
  const fov = '{"group_name": "/graphics/basic", "options": [{\r\n "name": "FieldOfView",\r\n "type": "float",\r\n "value": 85.0,\r\n "default_value": 80.0 }]}';
  assert.equal(gd.readFieldOfView(fov), 85);
  assert.equal(gd.readFieldOfView(settingsText), undefined);
  assert.equal(gd.readFieldOfView('{"name": "FieldOfView", "value": "x"}'), undefined);
});
await check("game display: a patch changes only the two options", () => {
  const next = gd.patchDisplay(settingsText, { windowMode: { value: "Windowed", index: 0 }, resolution: { value: "1920x1080" } });
  assert.deepEqual(gd.readDisplay(next), { windowMode: { value: "Windowed", index: 0 }, resolution: { value: "1920x1080", index: 2 } });
  assert.equal(next.replace('"Windowed",\r\n                    "index": 0', '"BorderlessWindowed",\r\n                    "index": 1').replace("1920x1080", "3840x2160"), settingsText);
  assert.ok(next.includes('"value": "None"'));
  JSON.parse(next);
});
await check("game display: set windowed, then restore, gives the file back byte for byte", () => {
  const f = path.join(tmp, "UserSettings.json");
  fs.writeFileSync(f, settingsText);
  const restore = gd.setWindowed("1920x1080", f);
  assert.deepEqual(restore, { file: f, windowMode: { value: "BorderlessWindowed", index: 1 }, resolution: { value: "3840x2160", index: 2 } });
  assert.equal(gd.readDisplay(fs.readFileSync(f, "utf8")).windowMode.value, "Windowed");
  assert.equal(gd.restoreDisplay(restore), true);
  assert.equal(fs.readFileSync(f, "utf8"), settingsText);
  assert.equal(gd.setWindowed("1920x1080", path.join(tmp, "none.json")), undefined);
});
await check("game display: the size for a tab", () => {
  assert.equal(gd.pickResolution({ width: 2031, height: 1339 }), "1920x1080");
  assert.equal(gd.pickResolution({ width: 1815, height: 1339 }), "1280x720");
  assert.equal(gd.pickResolution({ width: 900, height: 500 }), "1280x720");
  assert.equal(gd.pickResolution({ width: 5000, height: 3000 }), "1920x1080");
  assert.equal(gd.pickResolution({ width: 900, height: 500 }, "2560 x 1440"), "2560x1440");
  assert.equal(gd.pickResolution(undefined), "1920x1080");
  // With the game's own list, in any order, a bigger listed size is taken when it fits.
  const listed = ["3840x2160", "1280x720", "1920x1080"];
  assert.equal(gd.pickResolution({ width: 5000, height: 3000 }, "auto", listed), "3840x2160");
  assert.equal(gd.pickResolution({ width: 2031, height: 1339 }, "auto", listed), "1920x1080");
  assert.equal(gd.fitsTab("1920x1080", { width: 2031, height: 1079 }), false);
  assert.equal(gd.fitsTab("1920x1080", { width: 1920, height: 1080 }), true);
});
await check("game start: REDmod files older than the game's, a script error, and a game still closing", () => {
  const gs = require("../dist/gameStart.js");
  const game = path.join(tmp, "game-start");
  const put = (rel, text, time) => {
    const f = path.join(game, rel);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, text);
    if (time) fs.utimesSync(f, time, time);
  };
  const old = new Date(2026, 10, 1);
  const patched = new Date(2026, 11, 10);
  assert.deepEqual(gs.staleRedmod(game), [], "no game folder");
  for (const n of ["final.redscripts", "tweakdb.bin", "tweakdb_ep1.bin"]) put(`r6/cache/${n}`, "", patched);
  assert.deepEqual(gs.staleRedmod(game), [], "nothing built by REDmod");
  put("r6/cache/modded/final.redscripts", "", old);
  put("r6/cache/modded/tweakdb.bin", "", new Date(2026, 11, 11));
  put("r6/cache/modded/tweakdb_ep1.bin", "", patched);
  assert.deepEqual(gs.staleRedmod(game), ["final.redscripts"], "only the older one");

  assert.deepEqual(gs.readStart(game), { closing: false }, "no logs");
  const error = "[2026-12-20 09:56:24.271] [error   ] [ 25464] [RED4ext] Script validation error: Missing native class 'RenderScriptInterface'\r\n";
  const quitting = "[2026-12-20 09:57:00.000] [info    ] [ 1] [REDnode] Overlay: the game is quitting: the host was ended\n";
  put("red4ext/logs/red4ext-2026-12-20-09-56-13.log", error);
  put("red4ext/logs/rednode-mods.log", quitting);
  assert.deepEqual(gs.readStart(game), { scriptError: "Missing native class 'RenderScriptInterface'", closing: false });
  assert.equal(gs.readStart(game, new Date(2026, 11, 20, 9, 56, 13, 900).getTime()).scriptError, "Missing native class 'RenderScriptInterface'", "a start in the same second");
  assert.deepEqual(gs.readStart(game, new Date(2026, 11, 20, 10, 2).getTime()), { closing: false }, "an earlier start's log is not this one's");
  put("red4ext/logs/rednode-2026-12-20-09-56-21.log", quitting);
  assert.equal(gs.readStart(game).closing, true);
  put("red4ext/logs/red4ext-2026-12-20-10-02-01.log", "fine");
  assert.deepEqual(gs.readStart(game), { closing: false }, "the newest start only, with REDnode's log of the same run");
});
await check("game run: the player's values are kept once and put back", () => {
  const local = path.join(tmp, "localappdata-run");
  const before = process.env.LOCALAPPDATA;
  process.env.LOCALAPPDATA = local;
  try {
    const gr = require("../dist/gameRun.js");
    const settings = path.join(tmp, "UserSettings-run.json");
    fs.writeFileSync(settings, settingsText);
    gr.keepRestore(gd.setWindowed("1920x1080", settings));
    gr.keepRestore({ file: settings, windowMode: { value: "Windowed", index: 0 }, resolution: { value: "1280x720", index: 0 } });
    assert.equal(gr.finishRestore().resolution.value, "3840x2160", "the first kept values are the player's own");
    assert.equal(fs.readFileSync(settings, "utf8"), settingsText);
    assert.equal(gr.finishRestore(), undefined);
  } finally {
    if (before === undefined) delete process.env.LOCALAPPDATA;
    else process.env.LOCALAPPDATA = before;
  }
});

await check("game tab: one window has the game at a time", async () => {
  const before = process.env.LOCALAPPDATA;
  process.env.LOCALAPPDATA = path.join(tmp, "localappdata-claim");
  try {
    const gr = require("../dist/gameRun.js");
    const file = path.join(process.env.LOCALAPPDATA, "REDcode", "game-tab-window.json");
    const put = (pid, at) => fs.writeFileSync(file, JSON.stringify({ id: "other", pid, at }));
    const read = () => JSON.parse(fs.readFileSync(file, "utf8"));
    assert.equal(gr.tabTaken(), false);
    const first = gr.claimTab(() => {});
    assert.equal(read().pid, process.pid);
    assert.equal(gr.tabTaken(), true);
    assert.equal(gr.claimTab(() => {}), undefined, "a second window");
    first.silent(77);
    assert.equal(read().game, 77, "a game that does not answer is noted at once");
    assert.equal(gr.leftGame(), undefined, "but not left while its window runs");
    first.silent(undefined);
    assert.equal("game" in read(), false);
    first.release();
    assert.equal(fs.existsSync(file), false);
    first.silent(77);
    assert.equal(fs.existsSync(file), false, "a claim given up writes nothing");
    const leave = (pid, game, at = Date.now()) => fs.writeFileSync(file, JSON.stringify({ id: "gone", pid, at, game }));
    leave(2 ** 30 + 2, 77);
    assert.deepEqual(gr.leftGame(), { id: "gone", game: 77 }, "left by a window that has ended");
    leave(2 ** 30 + 2);
    assert.equal(gr.leftGame(), undefined, "a game that answered is left whole");
    leave(process.ppid, 77, Date.now() - 60000);
    assert.equal(gr.leftGame(), undefined, "a window that runs but was asleep still has it");
    put(process.ppid, Date.now() - 5000);
    assert.equal(gr.claimTab(() => {}), undefined, "another window's, alive");
    put(process.ppid, Date.now() - 21000);
    const old = gr.claimTab(() => {});
    assert.equal(read().pid, process.pid, "one that said nothing for 20 seconds is dead");
    put(process.ppid, Date.now());
    old.release();
    assert.equal(read().id, "other", "another window's claim is not taken away");
    put(2 ** 30 + 2, Date.now());
    let lost = 0;
    const next = gr.claimTab(() => lost++);
    assert.equal(read().pid, process.pid, "one whose process is gone is dead");
    const at = read().at;
    await new Promise((r) => setTimeout(r, 5300));
    assert.ok(read().at > at, "kept alive every 5 seconds");
    put(process.ppid, Date.now());
    await new Promise((r) => setTimeout(r, 5000));
    assert.equal(lost, 1, "and said when another window has it");
    next.release();
    assert.deepEqual(fs.readdirSync(path.dirname(file)), ["game-tab-window.json"], "nothing is left beside it");
  } finally {
    if (before === undefined) delete process.env.LOCALAPPDATA;
    else process.env.LOCALAPPDATA = before;
  }
});
await check("bridge install: the same version again loses nothing when it fails or is in use", async () => {
  const { build } = await import("esbuild");
  const out = path.join(tmp, "bridgeUpdater.cjs");
  await build({ entryPoints: [path.join(import.meta.dirname, "../src/bridgeUpdater.ts")], outfile: out, bundle: true, platform: "node", format: "cjs", logLevel: "error" });
  const { installRelease } = require(out);
  const dir = path.join(tmp, "bridge", "1.0.0");
  const exe = path.join(dir, "REDbridge.exe");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "a.dll"), "a");
  fs.writeFileSync(exe, "old");
  const release = { version: "1.0.0", tag: "v1.0.0", url: "", asset: { name: "x-win-x64.zip", url: "data:application/zip,nothing", size: 7 } };
  const install = () => installRelease(release, dir, () => {}, () => {});
  const whole = (what) => {
    assert.deepEqual(fs.readdirSync(dir).sort(), ["REDbridge.exe", "a.dll"], what);
    assert.deepEqual(fs.readdirSync(path.dirname(dir)), ["1.0.0"], what);
  };
  await assert.rejects(install(), /unpack|contain/);
  whole("after a download that does not unpack");
  if (process.platform !== "win32") return;
  // A program that runs from the folder, as another window's REDbridge does.
  fs.copyFileSync(process.execPath, exe);
  const { execFileSync, spawn } = await import("node:child_process");
  const other = spawn(exe, ["-e", "setTimeout(() => {}, 30000)"], { stdio: "ignore", windowsHide: true });
  await new Promise((r, no) => (other.once("spawn", r), other.once("error", no)));
  try {
    await assert.rejects(install(), /in use/);
    whole("while it runs");
  } finally {
    const gone = new Promise((r) => other.once("exit", r));
    other.kill();
    await gone;
  }
  // And a good one takes its place whole.
  const made = path.join(tmp, "made");
  fs.mkdirSync(made);
  fs.writeFileSync(path.join(made, "REDbridge.exe"), "new");
  execFileSync(path.join(process.env.SystemRoot, "System32", "tar.exe"), ["-acf", "made.zip", "REDbridge.exe"], { cwd: made, windowsHide: true });
  release.asset.url = `data:application/zip;base64,${fs.readFileSync(path.join(made, "made.zip")).toString("base64")}`;
  assert.equal(await install(), exe);
  assert.equal(fs.readFileSync(exe, "utf8"), "new");
  assert.deepEqual(fs.readdirSync(dir), ["REDbridge.exe"]);
});

// ---- sector scripts (docs/design/sector-scripts.md) ----
const sn = require("../dist/sectorNodes.js");
const ss = require("../dist/sectorScripts.js");
const cname = (v) => ({ $type: "CName", $storage: "string", $value: v });
const depot = (v) => ({ DepotPath: { $type: "ResourcePath", $storage: v ? "string" : "uint64", $value: v || "0" }, Flags: "Default" });
const entry = (nodeIdx, d, x) => ({ $type: "worldCompiledNodeInstanceSetupInfo", nodeIdx: String(nodeIdx), streamingDistance: d, transform: { $type: "Transform", position: { $type: "Vector4", X: x, Y: 2, Z: 3, W: 0 } } });
const sectorJson = () => ({
  Header: {},
  Data: {
    RootChunk: {
      nodes: [
        { HandleId: "0", Data: { $type: "worldStaticMeshNode", debugName: cname("crate"), mesh: depot("base\\props\\crate.mesh"), meshAppearance: cname("default") } },
        { HandleId: "1", Data: { $type: "worldEntityNode", debugName: cname("None"), entityTemplate: depot("base\\gameplay\\token.ent"), appearanceName: cname("red"), spot: { HandleId: "2", Data: { $type: "AISpot", radius: 1 } } } },
      ],
      nodeData: { BufferId: "0", Data: [entry(0, 30, 1), entry(1, 120, 2), entry(0, 44.5, 3)] },
    },
  },
});
await check("sector scripts: a node joins its entry and its node, names as text", () => {
  const nodes = sn.sectorNodes("s", sectorJson());
  assert.equal(nodes.length, 3);
  const [a, b, c] = nodes;
  assert.equal(a.id, "s#0");
  assert.equal(a.type, "worldStaticMeshNode");
  assert.equal(a.mesh, "base\\props\\crate.mesh");
  assert.equal(a.appearance, "default");
  assert.equal(a.debugName, "crate");
  assert.deepEqual(a.position, [1, 2, 3]);
  assert.equal(b.mesh, null);
  assert.equal(b.resource, "base\\gameplay\\token.ent");
  assert.equal(b.debugName, null, "None is no name");
  assert.equal(b.get("spot.radius"), 1, "a handle's Data is stepped into");
  assert.equal(c.nodeIndex, 0);
  assert.equal(a.get("streamingDistance"), 30, "the entry's own value");
  assert.equal(a.get("meshAppearance"), "default", "the node's own value, as text");
  assert.equal(a.get("nope"), undefined);
});
await check("sector scripts: set records document paths, in the old value's form, and undoes itself", () => {
  const changes = new Map();
  const [a, b] = sn.sectorNodes("s", sectorJson(), changes);
  a.set("streamingDistance", 90);
  a.set("meshAppearance", "rusty");
  b.set("spot.radius", 2);
  a.set("streamingDistance", 90); // the same again: no second change
  const list = [...changes.values()];
  assert.deepEqual(list.map((c) => c.path), ["nodeData.Data.0.streamingDistance", "nodes.0.Data.meshAppearance", "nodes.1.Data.spot.Data.radius"]);
  assert.deepEqual(list[1].to, cname("rusty"));
  assert.equal(a.get("meshAppearance"), "rusty", "a later get sees the change");
  assert.deepEqual(sn.changeToOp(list[0]), { op: "replace", path: "nodeData.Data.0.streamingDistance", value: 90 });
  a.set("streamingDistance", 30); // back to what it was: no change
  assert.equal(changes.has("nodeData.Data.0.streamingDistance"), false);
  assert.throws(() => a.set("nope", 1), /has no nope/);
  // A path into an empty resource reference becomes text.
  assert.deepEqual(sn.wrapValue(depot(""), "base\\x.mesh").DepotPath, { $type: "ResourcePath", $storage: "string", $value: "base\\x.mesh" });
  assert.match(sn.describeChange(list[0]), /^#0: streamingDistance 30 → 90$/);
});
await check("sector scripts: names from the text, file names, the template lists", () => {
  assert.deepEqual(ss.describeScript(`export default { name: "Short \\"ones\\"", description: 'Finds them', visit() {} }`, "x.mjs"), { name: 'Short "ones"', description: "Finds them" });
  assert.deepEqual(ss.describeScript("export default { visit() {} }", "C:\\s\\my-script.mjs"), { name: "my-script", description: "" });
  assert.equal(ss.scriptFileName("Short streaming distance!"), "short-streaming-distance.mjs");
  const dir = path.join(tmp, "scripts");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "b.mjs"), ss.scriptTemplate("Beta"));
  fs.writeFileSync(path.join(dir, "a.mjs"), ss.scriptTemplate("Alpha"));
  fs.writeFileSync(path.join(dir, "notes.txt"), "");
  const list = ss.listScripts([{ place: "mine", dir }, { place: "project", dir: path.join(tmp, "none") }]);
  assert.deepEqual(list.map((s) => s.name), ["Alpha", "Beta"]);
  assert.equal(list[0].place, "mine");
});
await check("sector scripts: a written script is checked, named by its name, listed, and replaced only when asked", () => {
  const dir = path.join(tmp, "written", ".redcode", "scripts");
  const source = `export default { name: "Far Lights", description: "Finds lights", visit(node, ctx) { if (node.type.includes("Light")) ctx.select(node); } };`;
  const s = ss.writeScript(dir, "project", source);
  assert.equal(s.file, path.join(dir, "far-lights.mjs"));
  assert.deepEqual([s.name, s.description, s.place, s.replaced], ["Far Lights", "Finds lights", "project", false]);
  assert.deepEqual(ss.listScripts([{ place: "project", dir }]).map((x) => x.name), ["Far Lights"]);
  assert.throws(() => ss.writeScript(dir, "project", source), /already/);
  assert.equal(ss.writeScript(dir, "project", source, true).replaced, true);
  assert.match(ss.checkScript(""), /empty/);
  assert.match(ss.checkScript(`const x = { name: "A", visit() {} };`), /no default export/);
  assert.match(ss.checkScript(`export default { name: "A" };`), /neither visit/);
  assert.match(ss.checkScript(`export default { visit() {} };`), /no name/);
  assert.match(ss.checkScript(`export default { name: "A", visit(node, ctx) { if ( } };`), /does not parse[\s\S]*SyntaxError/);
  assert.equal(ss.checkScript(ss.scriptTemplate("Alpha")), undefined);
  assert.throws(() => ss.writeScript(dir, "project", `export default { name: "B", visit() { ` ), /does not parse/);
  assert.equal(fs.existsSync(path.join(dir, "b.mjs")), false);
});
await check("sector scripts: a script is known by its text, so a changed one is asked about again", () => {
  const file = write("known/a.mjs", ss.scriptTemplate("Alpha"));
  assert.equal(ss.isKnownScript([], file), false);
  let list = ss.withKnownScript([], file);
  assert.match(list[0], /a\.mjs\|[0-9a-f]{64}$/);
  assert.equal(ss.isKnownScript(list, file.toUpperCase()), true);
  fs.writeFileSync(file, ss.scriptTemplate("Alpha") + "// changed\n");
  assert.equal(ss.isKnownScript(list, file), false);
  assert.equal(ss.knowsScriptFile(list, file), true);
  list = ss.withKnownScript(list, file);
  assert.equal(list.length, 1);
  assert.equal(ss.isKnownScript(list, file), true);
  // An entry of REDcode 0.10.17 and older, a bare path: the file is known of, its text is not.
  const old = [path.resolve(file).toLowerCase()];
  assert.equal(ss.isKnownScript(old, file), false);
  assert.equal(ss.knowsScriptFile(old, file), true);
  assert.equal(ss.withKnownScript(old, file).length, 1);
  assert.equal(ss.isKnownScript(list, path.join(tmp, "known", "gone.mjs")), false);
  assert.equal(ss.knowsScriptFile(list, path.join(tmp, "known", "a.mjs.bak")), false);
});
await check("sector scripts: a run in its own process selects, changes, calls REDcode and fails cleanly", async () => {
  const json = write("scripts/sector.json", JSON.stringify(sectorJson()));
  const runner = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "dist", "scriptRunner.js");
  const script = write(
    "scripts/raise.mjs",
    `export default { name: "Raise", async visit(node, ctx) {
      if (node.streamingDistance < 45) { ctx.select(node); node.set("streamingDistance", 90); }
      if (node.entry === 1) ctx.log("token", (await ctx.game.read("base\\\\x.mesh")).answer);
    } };`,
  );
  const logs = [];
  const calls = [];
  const r = await ss.runScript({ runner, script, sector: "s", json, onLog: (l) => logs.push(l), onCall: async (method, params) => (calls.push([method, params]), JSON.stringify({ Data: { RootChunk: { answer: 42 } } })) }).result;
  assert.deepEqual(r.selected, [0, 2]);
  assert.deepEqual(r.changes.map((c) => c.path), ["nodeData.Data.0.streamingDistance", "nodeData.Data.2.streamingDistance"]);
  assert.equal(r.visited, 3);
  assert.deepEqual(calls, [["read", { path: "base\\x.mesh" }]]);
  assert.deepEqual(logs, ["token 42"]);
  // On the selection, a script that selects nothing leaves the view's selection alone.
  const quiet = write("scripts/quiet.mjs", `export default { visit(node, ctx) { ctx.log(node.id); } };`);
  const q = await ss.runScript({ runner, script: quiet, sector: "s", json, only: [1] }).result;
  assert.equal(q.selected, null);
  assert.equal(q.visited, 1);
  // The view's selection reaches ctx.selected() however a script runs: the shipped example, run on every node.
  const example = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "media", "scripts", "every-copy-of-a-mesh.mjs");
  const said = [];
  const e = await ss.runScript({ runner, script: example, sector: "s", json, selection: [0], onLog: (l) => said.push(l) }).result;
  assert.deepEqual(e.selected, [0, 2], "both entries that draw the crate");
  assert.equal(e.visited, 3);
  assert.deepEqual(said, ["1 mesh"]);
  const none = await ss.runScript({ runner, script: example, sector: "s", json }).result;
  assert.equal(none.selected, null, "with nothing selected it says so and selects nothing");
  // A cooked node keeps its meshes in inner nodes, picked by each entry's instanceIndex.
  const cooked = sectorJson();
  const inner = (m) => ({ $type: "worldInstancedMeshInnerNode", mesh: depot(m), meshAppearance: cname("default") });
  cooked.Data.RootChunk.nodes.push({ HandleId: "3", Data: { $type: "worldInstancedMeshNode", debugName: cname("None"), buffer: { BufferId: "1", Data: { InnerNodes: [inner("base\\props\\rail.mesh"), inner("base\\props\\crate.mesh")] } } } });
  const at = (k) => ({ ...entry(2, 50, 9), instanceIndex: k });
  cooked.Data.RootChunk.nodeData.Data.push(at(4294967295), at(1));
  const cn = sn.sectorNodes("s", cooked);
  assert.equal(cn[3].mesh, "base\\props\\rail.mesh", "no instanceIndex: the first inner node");
  assert.equal(cn[4].mesh, "base\\props\\crate.mesh");
  assert.equal(cn[4].appearance, "default");
  const cookedJson = write("scripts/cooked.json", JSON.stringify(cooked));
  const ce = await ss.runScript({ runner, script: example, sector: "s", json: cookedJson, selection: [4] }).result;
  assert.deepEqual(ce.selected, [0, 2, 4], "the crates on their own nodes and the one inside the cooked node");
  const bad = write("scripts/bad.mjs", `export default { visit(node) { if (node.entry === 1) throw new Error("broken here"); } };`);
  await assert.rejects(ss.runScript({ runner, script: bad, sector: "s", json }).result, /broken here/);
  // Stop ends a script that never ends.
  const loop = write("scripts/loop.mjs", `export default { visit() { for (;;) {} } };`);
  const run = ss.runScript({ runner, script: loop, sector: "s", json });
  setTimeout(() => run.stop(), 300);
  await assert.rejects(run.result, (e) => e instanceof ss.ScriptStopped);
});
await check("sector layers L2 and L3: a run over layers, selections by id, changes per sector; Links and Select Placements", async () => {
  const runner = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "dist", "scriptRunner.js");
  const json = write("scripts/l2-own.json", JSON.stringify(sectorJson()));
  const other = write("scripts/l2-layer.json", JSON.stringify(sectorJson()));
  const raise = write("scripts/l2-raise.mjs", `export default { visit(node, ctx) { if (node.streamingDistance < 45) { ctx.select(node); node.set("streamingDistance", 90); } } };`);
  const r = await ss.runScript({ runner, script: raise, sector: "a", json, layers: [{ sector: "b", json: other }] }).result;
  assert.equal(r.visited, 6, "the layer's nodes after the opened sector's");
  assert.deepEqual(r.selected, [0, 2], "selected: the opened sector's entries, as before");
  assert.deepEqual(r.selectedIds, ["a#0", "a#2", "b#0", "b#2"]);
  assert.deepEqual(r.changes.map((c) => c.id), ["a#0", "a#2", "b#0", "b#2"], "the same path in two sectors is two changes");
  assert.deepEqual([...new Set(r.changes.map(sn.sectorOfChange))], ["a", "b"]);
  // On the selection by id: only the layer's entry 1, and ctx.selected() gives it; a number selects in the opened sector.
  const sel = write("scripts/l2-sel.mjs", `export default { run(ctx) { ctx.log(ctx.sectors().join(","), ctx.selected().map((n) => n.id).join(",")); ctx.select(1); ctx.select(ctx.selected()[0]); } };`);
  const said = [];
  const s = await ss.runScript({ runner, script: sel, sector: "a", json, layers: [{ sector: "b", json: other }], only: [], onlyIds: ["b#1"], selectionIds: ["b#1"], onLog: (l) => said.push(l) }).result;
  assert.deepEqual(said, ["a,b b#1"]);
  assert.deepEqual(s.selectedIds, ["a#1", "b#1"]);
  assert.deepEqual(s.selected, [1]);
  // Links: the cooked node's two entries share it; each places its own inner record; the files it uses.
  const cooked = sectorJson();
  const inner = (m) => ({ $type: "worldInstancedMeshInnerNode", mesh: depot(m), meshAppearance: cname("default") });
  cooked.Data.RootChunk.nodes.push({ HandleId: "3", Data: { $type: "worldInstancedMeshNode", debugName: cname("None"), buffer: { BufferId: "1", Data: { InnerNodes: [inner("base\\props\\rail.mesh"), inner("base\\props\\crate.mesh")] } } } });
  const at = (k) => ({ ...entry(2, 50, 9), instanceIndex: k });
  cooked.Data.RootChunk.nodeData.Data.push(at(4294967295), at(1));
  const crate = sn.entryLinks("s", cooked, 2);
  assert.deepEqual([crate.node, crate.nodePath, crate.placements, crate.inner, crate.files], [0, "nodes.0", [0, 2], undefined, ["base\\props\\crate.mesh"]]);
  const token = sn.entryLinks("s", cooked, 1);
  assert.deepEqual(token.files, ["base\\gameplay\\token.ent"]);
  const c4 = sn.entryLinks("s", cooked, 4);
  assert.deepEqual([c4.placements, c4.inner?.index, c4.inner?.path, c4.files], [[4], 1, "nodes.2.Data.buffer.Data.InnerNodes.1", ["base\\props\\crate.mesh"]], "a cooked node: the entries placing the same inner record, and that record's files only");
  assert.equal(sn.entryLinks("s", cooked, 3).inner?.index, 0, "no instanceIndex: the first inner record");
  assert.deepEqual(sn.placementsOf("s", cooked, "nodes.0"), [0, 2]);
  assert.deepEqual(sn.placementsOf("s", cooked, "nodes.0.Data.mesh"), [0, 2], "anything inside a node");
  assert.deepEqual(sn.placementsOf("s", cooked, "nodes.2.Data.buffer.Data.InnerNodes.1"), [4]);
  assert.deepEqual(sn.placementsOf("s", cooked, "nodes.2.Data.buffer.Data.InnerNodes.0.mesh"), [3]);
  assert.equal(sn.placementsOf("s", cooked, "nodeData.Data.0"), undefined);
  assert.throws(() => sn.entryLinks("s", cooked, 99), /no node data entry 99/);
});

await check("sector layers: findOverlaps keeps sectors whose things reach in, in groups, nearest first, and caches their boxes", async () => {
  const box = (a, b) => ({ min: a, max: b });
  const item = (min, max) => ({ index: 0, node: 0, kind: "worldMeshNode", transform: { position: min, rotation: [0, 0, 0, 1] }, bounds: box(min, max) });
  const sectors = [
    { path: "own.streamingsector", kind: "exterior", level: 0, box: box([0, 0, 0], [100, 100, 100]) },
    { path: "near.streamingsector", kind: "exterior", level: 0, box: box([30, 0, 0], [130, 100, 100]) },
    { path: "far.streamingsector", kind: "exterior", level: 0, box: box([39, 0, 0], [300, 100, 100]) },
    { path: "outside.streamingsector", kind: "exterior", level: 0, box: box([35, 0, 0], [150, 100, 100]) },
    { path: "coarse.streamingsector", kind: "exterior", level: 1, box: box([-500, -500, -500], [500, 500, 500]) },
    { path: "quest_a.streamingsector", kind: "quest", level: 0, box: box([-1e6, -1e6, -1e6], [1e6, 1e6, 1e6]), variants: 2 },
    { path: "inside.streamingsector", kind: "interior", level: 1, box: box([0, 0, 0], [20, 20, 20]) },
  ];
  const items = {
    "own.streamingsector": [item([10, 10, 10], [40, 40, 40])],
    "near.streamingsector": [item([35, 35, 35], [60, 60, 60]), item([80, 80, 80], [90, 90, 90])],
    "far.streamingsector": [item([39, 10, 10], [45, 20, 20])],
    "outside.streamingsector": [item([70, 70, 70], [80, 80, 80])],
    "coarse.streamingsector": [{ index: 0, node: 0, kind: "worldEntityNode", transform: { position: [20, 20, 20], rotation: [0, 0, 0, 1] }, bounds: null }],
    "quest_a.streamingsector": [item([5, 5, 5], [12, 12, 12])],
    "inside.streamingsector": [],
  };
  const calls = [];
  const bridge = {
    request: async (method, params) => {
      calls.push(`${method} ${params?.path ?? ""}`);
      if (method === "sector.find") return { sectors };
      return { items: items[params.path] };
    },
  };
  const cacheDir = path.join(tmp, "overlaps");
  const seen = [];
  const found = await wv.findOverlaps(bridge, "own.streamingsector", { cacheDir, onLayer: (l) => seen.push(l.path) });
  assert.deepEqual(found.map((l) => [l.path, l.group, l.reach]), [
    ["near.streamingsector", "neighbours", 1],
    ["far.streamingsector", "neighbours", 1],
    ["coarse.streamingsector", "levels", 1],
    ["quest_a.streamingsector", "global", 1],
  ]);
  assert.deepEqual(seen, found.map((l) => l.path));
  assert.equal(found[2].byPosition, 1, "a thing with no box counts by where it stands");
  assert.equal(found[3].variants, 2);
  // Again: every candidate's boxes come from the cache, so only the opened sector is read.
  calls.length = 0;
  await wv.findOverlaps(bridge, "own.streamingsector", { cacheDir });
  assert.deepEqual(calls.filter((c) => c.startsWith("sector.nodes")), ["sector.nodes own.streamingsector"]);
});

await check("sector overlaps O2: a layer's matching entries, a sector loaded as a list of its things, a script on what is drawn", async () => {
  const box = (a, b) => ({ min: a, max: b });
  const t = (x) => ({ position: [x, 0, 0], rotation: [0, 0, 0, 1], scale: [1, 1, 1] });
  const mesh = (index, res, min, max, more = {}) => ({ index, node: index, kind: "worldMeshNode", resource: res, transform: t(min[0]), bounds: box(min, max), ...more });
  const L = "layer.streamingsector";
  const layer = [
    mesh(0, "m\\wall.mesh", [35, 35, 35], [60, 60, 60]),
    mesh(1, "m\\far.mesh", [80, 80, 80], [90, 90, 90]),
    { index: 2, node: 2, kind: "worldInstancedMeshNode", resource: "m\\wall.mesh", transform: t(0), instances: [t(20), t(21), t(22)], bounds: box([15, 15, 15], [25, 25, 25]) },
    { index: 3, node: 3, kind: "worldEntityNode", resource: "e\\lamp.ent", transform: { position: [20, 20, 20], rotation: [0, 0, 0, 1] }, bounds: null },
    { index: 4, node: 4, kind: "worldEntityNode", resource: "e\\far.ent", transform: { position: [95, 95, 95], rotation: [0, 0, 0, 1] }, bounds: null },
  ];
  const sectors = [
    { path: "own.streamingsector", kind: "exterior", level: 0, box: box([0, 0, 0], [100, 100, 100]) },
    { path: L, kind: "exterior", level: 0, box: box([0, 0, 0], [100, 100, 100]) },
  ];
  const calls = [];
  const bridge = {
    async request(method, params) {
      calls.push(method);
      if (method === "sector.find") return { sectors };
      if (method === "sector.nodes") return { items: params.path === L ? layer : [mesh(0, "m\\own.mesh", [10, 10, 10], [40, 40, 40])] };
      if (method === "archive.extract") {
        fs.mkdirSync(path.dirname(params.outFile), { recursive: true });
        fs.writeFileSync(params.outFile, "mesh");
        return {};
      }
      if (method === "project.export") {
        const out = path.join(params.rawDir, path.relative(params.archiveDir, params.file)).replace(/\.mesh$/i, ".glb");
        fs.mkdirSync(path.dirname(out), { recursive: true });
        fs.writeFileSync(out, "glb");
        return { ok: true };
      }
      throw new Error(`unexpected ${method}`);
    },
  };
  // Every matching entry, not only the first few kept for Why.
  const [found] = await wv.findOverlaps(bridge, "own.streamingsector", { cacheDir: path.join(tmp, "overlaps-o2"), matchLimit: 1 });
  assert.deepEqual([found.path, found.reach, found.matches.length, found.entries], [L, 3, 1, [0, 2, 3]]);
  // itemsToBatches: an entry keeps all its copies, "<entry>.<copy>" one; a mesh with no place left is not there.
  const only = (list) => wv.itemsToBatches(L, layer, undefined, new Set(list.map(String)));
  const a = only(found.entries);
  assert.deepEqual([...a.meshes.keys()], ["m\\wall.mesh"]);
  assert.deepEqual(a.meshes.get("m\\wall.mesh").placements.map((p) => p.id.split("#")[1]), ["0", "2.0", "2.1", "2.2"]);
  assert.deepEqual(a.markers.map((m) => m.id.split("#")[1]), ["3"]);
  assert.deepEqual(only(["2.1"]).meshes.get("m\\wall.mesh").placements.map((p) => p.id.split("#")[1]), ["2.1"]);
  assert.equal(only([]).meshes.size + only([]).markers.length, 0, "an empty list draws nothing");
  // The loader: only the listed things' meshes are exported; another list for the same sector reads it again.
  const got = [];
  const marked = [];
  const unloaded = [];
  const loader = wv.createSectorLoader(bridge, { cacheDir: path.join(tmp, "wvcache-o2"), onMesh: (m) => got.push(`${m.mesh}:${m.placements.length}`), onMarkers: (s, m) => marked.push(m.length), onUnload: (s) => unloaded.push(s) });
  calls.length = 0;
  await loader.set([{ path: L, only: found.entries }]);
  assert.deepEqual([got, marked, calls.filter((c) => c === "project.export").length], [["m\\wall.mesh:4"], [1], 1], "m\\far.mesh is not exported");
  await loader.set([{ path: L, only: [...found.entries].reverse() }]);
  assert.deepEqual([unloaded, calls.filter((c) => c === "sector.nodes").length], [[], 1], "the same list in another order is the same load");
  got.length = 0;
  await loader.set([{ path: L }]);
  assert.deepEqual([unloaded, got.sort(), marked], [[L], ["m\\far.mesh:1", "m\\wall.mesh:4"], [1, 2]], "Full: taken out and read whole");
  // A script over a layer that draws only what matched visits those things alone.
  const runner = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "dist", "scriptRunner.js");
  const json = write("scripts/o2-own.json", JSON.stringify(sectorJson()));
  const other = write("scripts/o2-layer.json", JSON.stringify(sectorJson()));
  const count = write("scripts/o2-count.mjs", `export default { visit(node, ctx) { ctx.select(node); } };`);
  const r = await ss.runScript({ runner, script: count, sector: "a", json, layers: [{ sector: "b", json: other, only: [1] }] }).result;
  assert.deepEqual(r.selectedIds, ["a#0", "a#1", "a#2", "b#1"]);
});

await check("sector overlaps O1: thing to thing, by role, wrong boxes left out, Nearby, Area, and why", async () => {
  const box = (a, b) => ({ min: a, max: b });
  let n = 0;
  const thing = (kind, min, max, extra = {}) => ({ index: n++, node: 0, kind, resource: `${kind}.mesh`, transform: { position: extra.position ?? min, rotation: [0, 0, 0, 1] }, bounds: max ? box(min, max) : null, ...extra });
  const world = box([-2000, -2000, -2000], [2000, 2000, 2000]);
  const sectors = ["own", "gap", "above", "helper", "bridge", "far", "proxy", "near"].map((p) => ({ path: `${p}.streamingsector`, kind: "exterior", level: 0, box: world }));
  const items = {
    // Two groups 1 km apart, and an occluder whose node sits at the origin with its box over its copies, as REDbridge
    // 0.21.0 and later give it (probe O0's case, REDbridge #25).
    "own.streamingsector": [
      thing("worldMeshNode", [0, 0, 0.5], [10, 10, 10]),
      thing("worldMeshNode", [1000, 0, 0], [1010, 10, 10]),
      thing("worldInstancedOccluderNode", [600, 600, 0], [601, 601, 1], { position: [0, 0, 0], instances: [{}, {}] }),
      thing("worldCookedCollisionNode", [500, 0, 0], [510, 10, 10]),
    ],
    // In the gap between the groups: inside the box around them, touching neither.
    "gap.streamingsector": [thing("worldMeshNode", [500, 0, 0], [510, 10, 10])],
    // Straight above the first group, with Z ranges apart.
    "above.streamingsector": [thing("worldMeshNode", [0, 0, 20], [10, 10, 30])],
    // A helper on the first group: only with Helpers on.
    "helper.streamingsector": [thing("worldCookedCollisionNode", [2, 2, 2], [4, 4, 4])],
    // A long thing from elsewhere reaching into the second group.
    "bridge.streamingsector": [thing("worldCookedStaticMeshNode", [900, 2, 2], [1005, 4, 4])],
    // 3 m from the first group: only with Nearby 5.
    "near.streamingsector": [thing("worldMeshNode", [13, 0, 0], [15, 10, 10])],
    "far.streamingsector": [thing("worldMeshNode", [-1500, -1500, 0], [-1490, -1490, 10]), thing("worldEntityNode", [5, 5, 5], null, { resource: "x.ent" })],
    "proxy.streamingsector": [thing("worldCookedGenericProxyMeshNode", [0, 0, 0], [12, 12, 12])],
  };
  const bridge = { request: async (method, params) => (method === "sector.find" ? { sectors } : { items: items[params.path] }) };
  const cacheDir = path.join(tmp, "overlaps-o1");
  const paths = (list) => list.map((l) => l.path.replace(".streamingsector", ""));
  let query;
  const strict = await wv.findOverlaps(bridge, "own.streamingsector", { cacheDir, onQuery: (q) => (query = q) });
  assert.deepEqual(paths(strict).sort(), ["bridge", "far"], "the gap, the thing above, the helper, the near one and the proxy are not listed");
  assert.equal(query.footprint, 2, "the two meshes make the footprint; the occluder and the collision do not");
  assert.deepEqual(query.leftOut, [], "the occluder at 0, 0, 0 is placed by its copies' box, not left out");
  const bridgeLayer = strict.find((l) => l.path === "bridge.streamingsector");
  assert.equal(bridgeLayer.matches[0].meets.class, "worldMeshNode", "Why names the opened sector's thing it meets");
  assert.deepEqual(bridgeLayer.matches[0].meets.box, box([1000, 0, 0], [1010, 10, 10]));
  const farLayer = strict.find((l) => l.path === "far.streamingsector");
  assert.equal(farLayer.reach, 1);
  assert.equal(farLayer.byPosition, 1, "an entity counts by where it stands");
  // Helpers, Proxies and Nearby each bring their own back.
  assert.ok(paths(await wv.findOverlaps(bridge, "own.streamingsector", { cacheDir, helpers: true })).includes("helper"));
  assert.ok(paths(await wv.findOverlaps(bridge, "own.streamingsector", { cacheDir, helpers: true })).includes("gap"), "with Helpers, the collision in the gap makes footprint");
  assert.ok(paths(await wv.findOverlaps(bridge, "own.streamingsector", { cacheDir, proxies: true })).includes("proxy"));
  const nearby = paths(await wv.findOverlaps(bridge, "own.streamingsector", { cacheDir, margin: 5 }));
  assert.ok(nearby.includes("near") && !nearby.includes("above"), "Nearby 5 m finds the one 3 m off, not the one 10 m above");
  // Area: the box alone, whatever the footprint.
  let areaQuery;
  const area = await wv.findOverlaps(bridge, "own.streamingsector", { cacheDir, area: box([495, -5, -5], [515, 15, 15]), onQuery: (q) => (areaQuery = q) });
  assert.deepEqual(paths(area), ["gap"]);
  assert.equal(area[0].matches[0].meets, null, "an area match meets the area");
  assert.equal(areaQuery.scope, "area");
  assert.equal(wv.roleOf("worldCookedGenericProxyMeshNode"), "proxy");
  assert.equal(wv.roleOf("worldStaticOccluderMeshNode"), "helper");
  assert.equal(wv.roleOf("worldStaticLightNode"), "detail");
  assert.equal(wv.roleOf("worldLightChannelVolumeNode"), "helper");
});

await check("cr2wValues: a buffer REDbridge sends whole becomes a read-only tree, read below from the value", async () => {
  const cv = require("../dist/cr2wValues.js");
  const buffer = {
    Data: null,
    InnerNodes: Array.from({ length: 570 }, (_, i) => ({ $type: "worldInstancedMeshInnerNode", mesh: { DepotPath: { $type: "ResourcePath", $storage: "string", $value: `m${i}.mesh` }, Flags: "Soft" }, lodLevelScales: 4294967295 })),
    TransformRanges: Array.from({ length: 570 }, (_, i) => ({ $type: "TransformRange", transformCount: 1, transformIndex: i })),
  };
  const calls = [];
  // A stand-in REDbridge: the buffer node with its Data as one value, and nothing below it.
  const fetch = async (p, offset, limit) => {
    calls.push(p);
    if (p === "nodes.179.Data.buffer") return { path: p, kind: "buffer", type: "DataBuffer", value: null, children: [{ name: "Data", kind: "value", type: "worldInstancedMeshNodeBuffer", preview: "WolvenKit.RED4.Types.worldInstancedMeshNodeBuffer", count: null, value: buffer }], total: null, offset: null };
    if (p === "nodes.179.Data.buffer.Data") return { path: p, kind: "value", type: "worldInstancedMeshNodeBuffer", value: buffer, children: null, total: null, offset: null };
    if (p.startsWith("nodes.179.Data.buffer.Data.")) throw new Error(`'${p}': 'InnerNodes' is below a value, which has no children`);
    throw new Error(`no ${p}`);
  };
  const cache = new Map();
  const b = await cv.readNode(fetch, cache, "nodes.179.Data.buffer");
  assert.deepEqual([b.children[0].kind, b.children[0].type, b.children[0].preview, b.children[0].value], ["class", "worldInstancedMeshNodeBuffer", "worldInstancedMeshNodeBuffer", null], "the Data child opens, named by its type, without its big value");
  const d = await cv.readNode(fetch, cache, "nodes.179.Data.buffer.Data");
  assert.deepEqual(d.children.map((c) => [c.name, c.kind, c.count]), [["Data", "null", null], ["InnerNodes", "array", 570], ["TransformRanges", "array", 570]]);
  assert.equal(d.readOnly, true);
  const page = await cv.readNode(fetch, cache, "nodes.179.Data.buffer.Data.InnerNodes", 400, 200);
  assert.deepEqual([page.kind, page.total, page.offset, page.children.length, page.children[0].name], ["array", 570, 400, 170, "400"]);
  calls.length = 0;
  const one = await cv.readNode(fetch, cache, "nodes.179.Data.buffer.Data.InnerNodes.541");
  assert.equal(calls.length, 0, "below the value, read from the cache");
  const mesh = one.children.find((c) => c.name === "mesh");
  assert.deepEqual([one.type, mesh.kind, mesh.value?.DepotPath?.$value], ["worldInstancedMeshInnerNode", "class", "m541.mesh"], "a small struct carries its value inline");
  const range = await cv.readNode(fetch, new Map(), "nodes.179.Data.buffer.Data.TransformRanges.541.transformIndex");
  assert.deepEqual([range.kind, range.value], ["value", 541], "a path below the value, cold: found by going up to the value");
  await assert.rejects(cv.readNode(fetch, cache, "nodes.179.Data.buffer.Data.InnerNodes.570"), /No item 570/);
});

await check("a modder's report of 2026-11-29: places in metres, an entry's copies, proxies by their hide distances", async () => {
  const cv = require("../dist/cr2wValues.js");
  const fx = (m) => ({ $type: "FixedPoint", Bits: Math.round(m * 131072) });
  const copy = { $type: "RenderProxyTransform", transform: { $type: "WorldTransform", Position: { $type: "WorldPosition", x: fx(-1299.93), y: fx(1212.94), z: fx(61.55) }, Orientation: { $type: "Quaternion", i: 0, j: 0, k: -0.0436193384, r: 0.999048233 } }, scale: { $type: "Vector3", X: 1, Y: 1, Z: 1 } };
  assert.equal(cv.placePreview(fx(-1299.93)), "-1299.93 m");
  assert.equal(cv.placePreview(copy.transform.Position), "-1299.93, 1212.94, 61.55 m");
  assert.equal(cv.placePreview(copy), "at -1299.93, 1212.94, 61.55 m · turn 0, 0, -0.044, 0.999 · scale 1, 1, 1");
  assert.equal(cv.placePreview({ $type: "worldInstancedMeshInnerNode", mesh: {} }), undefined, "anything else keeps its type's name");
  assert.equal(cv.jsonChild("1541", copy).preview, cv.placePreview(copy), "a copy's row in the tree says where it stands");
  assert.equal(cv.jsonChild("x", fx(2)).preview, "2 m");
  // Links: an instanced entry's range of its node's transforms, so a copy's own transform can be opened.
  const s = sectorJson();
  s.Data.RootChunk.nodes.push({ HandleId: "3", Data: { $type: "worldInstancedMeshNode", buffer: { BufferId: "1", Data: { InnerNodes: [{ $type: "worldInstancedMeshInnerNode", mesh: depot("a.mesh") }, { $type: "worldInstancedMeshInnerNode", mesh: depot("b.mesh") }], TransformRanges: [{ transformCount: 3, transformIndex: 0 }, { transformCount: 26, transformIndex: 3 }] } }, cookedWorldTransformsBuffer: { BufferId: "2", Data: { Transforms: [] } } } });
  const node = s.Data.RootChunk.nodes.length - 1;
  s.Data.RootChunk.nodeData.Data.push({ ...entry(node, 50, 9), instanceIndex: 1 });
  const links = sn.entryLinks("s", s, s.Data.RootChunk.nodeData.Data.length - 1);
  assert.deepEqual(links.copies, { path: `nodes.${node}.Data.cookedWorldTransformsBuffer.Data.Transforms`, from: 3, count: 26 });
  assert.equal(sn.entryLinks("s", s, 0).copies, undefined, "a thing with no copies has none");
  // Roles: a proxy class's mesh the game never hides up close is detail; hide distances ride on each placement.
  const wv = require("../dist/worldViewHost.js");
  assert.equal(wv.roleOf("worldCookedGenericProxyMeshNode"), "proxy");
  assert.equal(wv.roleOf("worldCookedGenericProxyMeshNode", true), "detail");
  assert.equal(wv.roleOf("worldStaticOccluderMeshNode", true), "helper", "only proxies change");
  assert.equal(wv.roleOf("worldEntityProxyMeshNode", true), "proxy", "an entity's proxy stands in for the entity, whatever its near distance");
  const item = (index, hide) => ({ index, node: 0, kind: "worldCookedGenericProxyMeshNode", resource: "base\\a\\wall.mesh", transform: { position: [0, 0, 0], rotation: [0, 0, 0, 1] }, ...(hide ? { hide } : {}) });
  const placed = wv.itemsToBatches("s", [item(0, { near: 54.4, far: 319.6 }), item(1, { near: 0, far: 300 }), item(2)]).meshes.get("base\\a\\wall.mesh").placements;
  assert.deepEqual(placed.map((p) => p.hide), [{ near: 54.4, far: 319.6 }, { far: 300 }, undefined], "0 is no near distance; an older REDbridge gives none");
});

await check("sectorProps: what the selected entries and their nodes share, and the changes an edit makes", async () => {
  const sp = require("../dist/sectorProps.js");
  const cname = (v) => ({ $type: "CName", $storage: "string", $value: v });
  const entry = (i, node, dist, prio) => ({ path: `nodeData.Data.${i}`, kind: "class", type: "worldCompiledNodeInstanceSetupInfo", children: [
    { name: "nodeIdx", kind: "value", type: "Uint16", value: node },
    { name: "streamingDistance", kind: "value", type: "Float", value: dist },
    { name: "streamingPriority", kind: "value", type: "Uint8", value: prio },
    { name: "transform", kind: "class", type: "Transform", value: null },
  ] });
  const node = (i, type, app, shadows) => ({ path: `nodes.${i}.Data`, kind: "class", type, children: [
    { name: "meshAppearance", kind: "value", type: "CName", value: cname(app) },
    { name: "castShadows", kind: "value", type: "shadowsShadowCastingMode", value: shadows },
    ...(type === "worldMeshNode" ? [{ name: "forceAutoHideDistance", kind: "value", type: "Float", value: 50 }] : []),
  ] });
  const entries = [4, 9, 12];
  const entryNodes = [entry(4, 7, 40, 10), entry(9, 7, 40, 20), entry(12, 3, 40, 10)];
  const rows = sp.sharedProps(entryNodes);
  assert.deepEqual(rows.map((r) => [r.name, r.mixed]), [["streamingDistance", false], ["streamingPriority", true]], "a struct and nodeIdx are left out; the same value is not mixed");
  const nodes = new Map([[7, node(7, "worldMeshNode", "default", "Always")], [3, node(3, "worldInstancedMeshNode", "default", "Never")]]);
  const nrows = sp.sharedProps([...nodes.values()]);
  assert.deepEqual(nrows.map((r) => [r.name, r.mixed]), [["meshAppearance", false], ["castShadows", true]], "a property one node type lacks is left out");
  const set = sp.propChanges("s.streamingsector", entries, entryNodes, nodes, "entry", "streamingDistance", 90);
  assert.deepEqual(set.map((c) => [c.entry, c.path, c.from, c.to]), [[4, "nodeData.Data.4.streamingDistance", 40, 90], [9, "nodeData.Data.9.streamingDistance", 40, 90], [12, "nodeData.Data.12.streamingDistance", 40, 90]]);
  const same = sp.propChanges("s.streamingsector", entries, entryNodes, nodes, "entry", "streamingPriority", 10);
  assert.deepEqual(same.map((c) => c.entry), [9], "an entry that already has the value is not changed");
  const onNodes = sp.propChanges("s.streamingsector", entries, entryNodes, nodes, "node", "castShadows", "Always");
  assert.deepEqual(onNodes.map((c) => [c.entry, c.path]), [[12, "nodes.3.Data.castShadows"]], "each node once; node 7 has it already");
});

await check("the clip index: words in a clip's name or set path, ranked by fit to the open rig", async () => {
  const ci = require("../dist/clipIndex.js");
  const man = "base\\characters\\base_entities\\man_base\\man_base.rig";
  const big = "base\\characters\\base_entities\\man_big\\man_big.rig";
  const face = "base\\characters\\head\\pma\\h0_001_ma_c__player\\h0_001_ma_c__player_skeleton.rig";
  assert.equal(ci.isPersonRig(man), true);
  assert.equal(ci.isPersonRig("base\\characters\\entities\\player\\player_woman_skeleton.rig"), true);
  assert.equal(ci.isPersonRig("base\\characters\\base_entities\\man_base\\deformations_rig\\man_base_deformations.rig"), false, "a deformations rig is not a base rig");
  assert.equal(ci.isPersonRig(face), false);
  const index = { version: 1, built: "", rigs: [man, big, face], files: [
    ["base\\animations\\a\\big_fights.anims", 1, [["stand_fist_raise", 1.5], ["stand_idle", 3]]],
    ["base\\animations\\b\\man_fists.anims", 0, [["fist_clench_long_name", 0.8], ["wave", 2]]],
    ["base\\animations\\c\\face_fist.anims", 2, [["fist", 1]]],
    ["base\\animations\\d\\none.anims", -1, [["other", 1]]],
  ] };
  const r = ci.searchClips(index, "FIST", man);
  assert.deepEqual(r.hits.map((h) => [h.clip, h.fits]), [["fist_clench_long_name", "same"], ["wave", "same"], ["stand_fist_raise", "person"], ["fist", "other"]], "the same rig first, a word in the name before one only in the path, a face rig last");
  assert.equal(r.total, 4);
  assert.deepEqual(ci.searchClips(index, "stand raise", man).hits.map((h) => h.clip), ["stand_fist_raise"], "every word, any order");
  assert.deepEqual(ci.searchClips(index, "  ", man).hits, []);
  assert.equal(ci.searchClips(index, "fist", man, 2).hits.length, 2, "the limit");
  const dir = path.join(tmp, "cache");
  const call = { request: async (method, params) => {
    if (method === "archive.list") return { total: 3, items: [{ name: "x\\b.anims" }, { name: "x\\a.anims" }, { name: "x\\a.anims" }] };
    if (method === "anims.info" && params.files.length > 1) throw new Error("one bad file");
    if (params.files[0] === "x\\b.anims") throw new Error("bad");
    return { items: [{ path: params.files[0], rig: man, clips: [{ name: "wave_hello", duration: 1.234 }] }] };
  } };
  const seen = [];
  const built = await ci.buildClipIndex(call, dir, (done, total) => seen.push([done, total]));
  assert.deepEqual(built.files, [["x\\a.anims", 0, [["wave_hello", 1.23]]]], "a path in two archives once; a failing batch is read file by file and the bad file left out");
  assert.deepEqual(seen, [[2, 2]]);
  assert.deepEqual(ci.loadClipIndex(dir).files, built.files, "kept in the game cache");
  assert.equal(await ci.buildClipIndex(call, path.join(tmp, "cache2"), undefined, () => true), undefined, "cancelled: nothing written");
  assert.equal(ci.loadClipIndex(path.join(tmp, "cache2")), undefined);
});

await check("workspots: the entry tree, the sets per rig, the walk, the bodies and the search (the phone scene's PS0)", async () => {
  const ws = require("../dist/workspot.js");
  // A made-up workspot in WolvenKit's JSON shape: entries by approach, a sequence with a random list, exits, a reaction.
  const cn = (v) => ({ $type: "CName", $storage: "string", $value: v });
  const h = (Data) => ({ HandleId: "1", Data });
  const anim = (type, id, name, extra = {}) => h({ $type: type, id: { $type: "workWorkEntryId", id }, animName: cn(name), ...extra });
  const json = { Data: { RootChunk: { $type: "workWorkspotResource", workspotTree: { HandleId: "0", Data: {
    $type: "workWorkspotTree",
    rootEntry: h({ $type: "workSequence", id: { id: 1 }, idleAnim: cn("None"), list: [
      h({ $type: "workReactionSequence", id: { id: 2 }, idleAnim: cn("<no_auto_transition>"), list: [h({ $type: "workSequence", id: { id: 3 }, idleAnim: cn("rest"), list: [anim("workAnimClip", 4, "rest_bumped")] })] }),
      anim("workEntryAnim", 5, "walk__to__rest__turn90", { idleAnim: cn("rest"), movementType: "Walk" }),
      anim("workEntryAnim", 6, "rest__to__hold__turn0", { idleAnim: cn("hold"), movementType: "Stand" }),
      h({ $type: "workSequence", id: { id: 7 }, idleAnim: cn("hold"), list: [
        h({ $type: "workLookAtDrivenTurn", id: { id: 8 }, turnAngle: 120, turnAnimName: cn("hold__turn240") }),
        h({ $type: "workRandomList", id: { id: 9 }, minClips: 2, maxClips: 3, list: [anim("workAnimClip", 10, "hold__tap"), anim("workAnimClip", 11, "hold__scroll")] }),
      ] }),
      anim("workExitAnim", 12, "rest__to__walk__turn0", { idleAnim: cn("rest"), movementType: "Walk" }),
      anim("workExitAnim", 13, "hold__to__rest__turn0", { idleAnim: cn("hold"), movementType: "Stand" }),
    ] }),
    finalAnimsets: [
      { rig: { DepotPath: cn("base\\characters\\base_entities\\woman_base\\woman_base.rig") }, animations: { cinematics: [{ animSet: { DepotPath: cn("x\\w_hold.anims") } }, { animSet: { DepotPath: cn("x\\w_trans.anims") } }], gameplay: [] }, loadingHandles: [{ DepotPath: cn("x\\w_trans.anims") }] },
      { rig: { DepotPath: cn("base\\characters\\base_entities\\man_big\\man_big.rig") }, animations: { cinematics: [{ animSet: { DepotPath: cn("x\\mb.anims") } }] } },
    ],
  } } } } };
  const info = ws.parseWorkspot(json);
  assert.deepEqual(info.rows.map((r) => `${"-".repeat(r.depth)}${r.kind}:${r.anim ?? ""}`), [
    "Sequence:", "-Reaction:", "--Sequence:rest", "---Clip:rest_bumped", "-Entry:walk__to__rest__turn90", "-Entry:rest__to__hold__turn0",
    "-Sequence:hold", "--Turn:hold__turn240", "--Random:", "---Clip:hold__tap", "---Clip:hold__scroll", "-Exit:rest__to__walk__turn0", "-Exit:hold__to__rest__turn0",
  ], "every entry in the file's order, a sequence showing its idle, placeholders and None read as nothing");
  assert.equal(info.rows.find((r) => r.kind === "Random").detail, "picks 2 to 3");
  assert.equal(info.rows.find((r) => r.kind === "Turn").detail, "120°");
  assert.deepEqual(info.rigs.map((r) => r.sets), [["x\\w_hold.anims", "x\\w_trans.anims"], ["x\\mb.anims"]], "each rig's sets once, the loading handles folded in");
  assert.deepEqual(ws.playThrough(info), ["rest__to__hold__turn0", "hold", "hold__tap", "hold", "hold__scroll", "hold", "hold__to__rest__turn0"], "the standing entry, its idle, each clip back to the idle, the exit from that idle; the reaction and the turn left out");
  assert.deepEqual(ws.workspotBodies(info).map((b) => b.id), ["player_woman", "base\\characters\\base_entities\\woman_base\\woman_base.rig", "base\\characters\\base_entities\\man_big\\man_big.rig"], "V's woman's body first when it has a woman's set; no man's V without a man_base set");
  assert.equal(ws.workspotClips(info).length, 10, "each clip once: the idles, the entries, the clips, the turn and the exits");
  const index = { version: 1, built: "", items: [["base\\workspots\\ground\\generic__stand_cellphone__check__01.workspot", ["stand__2h_phone__tap", "idle"]], ["base\\workspots\\bar\\sit_drink.workspot", ["sit__drink", "sit__phone_check"]], ["base\\workspots\\x\\smoke.workspot", []]] };
  assert.deepEqual(ws.searchWorkspots(index, "phone").hits.map((h) => [h.path.split("\\").pop(), h.clips]), [["sit_drink.workspot", ["sit__phone_check"]], ["generic__stand_cellphone__check__01.workspot", []]].reverse(), "a word in the path first, then one only in a clip's name, which is named");
  assert.equal(ws.searchWorkspots(index, "phone drink").hits.length, 1, "every word, from the path or the clips");
  assert.equal(ws.searchWorkspots(index.items.map((i) => i[0]), "phone").total, 1, "without the index, the paths alone");
  const dir = path.join(tmp, "wscache");
  const fake = {
    request: async (method) => (method === "archive.list" ? { total: 2, items: [{ name: "w\\b.workspot" }, { name: "w\\a.workspot" }] } : {}),
    toJson: async (p) => (p === "w\\a.workspot" ? { json: JSON.stringify(json) } : Promise.reject(new Error("bad"))),
  };
  const built = await ws.buildWorkspotIndex(fake, dir);
  assert.deepEqual(built.items.map((i) => [i[0], i[1].length]), [["w\\a.workspot", 10], ["w\\b.workspot", 0]], "sorted; a workspot that cannot be read keeps its path");
  assert.deepEqual(ws.loadWorkspotIndex(dir).items, built.items, "kept in the game cache");
  assert.equal(await ws.buildWorkspotIndex(fake, path.join(tmp, "wscache2"), undefined, () => true), undefined, "cancelled: nothing written");
});

// ---- the world index (packages/world-view, docs/design/sector-overlaps.md, W1) ----

await check("world index: built from sector.find and sector.nodes, goes on after a stop, retries a failed sector, is found by box, goes stale with the archives", async () => {
  const wv = require("../dist/worldViewHost.js");
  const game = path.join(tmp, "wi-game");
  const exe = write("wi-game/bin/x64/Cyberpunk2077.exe", "exe");
  const archive = write("wi-game/archive/pc/content/basegame_4_gamedata.archive", "1234");
  const root = path.join(tmp, "wi-root");
  const box = (a, b) => ({ min: a, max: b });
  const t = (x, y, z) => ({ position: [x, y, z, 1], rotation: [0, 0, 0, 1] });
  const sectors = [
    { path: "base\\worlds\\a.streamingsector", kind: "exterior", level: 0, grid: [0, 0, 0], box: box([0, 0, 0], [64, 64, 64]) },
    { path: "base\\worlds\\b.streamingsector", kind: "exterior", level: 1, box: box([0, 0, 0], [128, 128, 128]), variants: 2 },
    { path: "base\\worlds\\c.streamingsector", kind: "quest", level: 0, box: box([500, 500, 0], [600, 600, 50]) },
    // A Phantom Liberty sector the base block lists too: once in the index.
    { path: "base\\worlds\\A.streamingsector", kind: "exterior", level: 0, box: box([0, 0, 0], [64, 64, 64]), replaces: true },
  ];
  const nodes = {
    "base\\worlds\\a.streamingsector": [
      { index: 0, node: 0, kind: "worldStaticMeshNode", resource: "base\\m\\crate.mesh", transform: t(10, 10, 0), bounds: box([9, 9, 0], [11, 11, 2]) },
      { index: 1, node: 1, kind: "worldInstancedMeshNode", resource: "base\\m\\crate.mesh", transform: t(0, 0, 0), instances: [t(20, 20, 0), t(30.25, 20, 0)], bounds: box([19, 19, 0], [31, 21, 2]) },
      { index: 2, node: 2, kind: "worldEntityNode", resource: "base\\e\\junk.ent", transform: t(40, 40, 1), bounds: null },
      { index: 3, node: 3, kind: "worldCollisionNode", transform: t(10, 10, 0), bounds: box([0, 0, 0], [5000, 10, 10]) },
    ],
    "base\\worlds\\b.streamingsector": [{ index: 0, node: 0, kind: "worldGenericProxyMeshNode", resource: "base\\m\\proxy.mesh", transform: t(10, 10, 0), bounds: box([0, 0, 0], [15, 15, 20]), hide: { near: 0 } }],
    "base\\worlds\\c.streamingsector": [{ index: 0, node: 0, kind: "worldStaticMarkerNode", transform: t(550, 550, 1) }],
  };
  let failC = 1;
  const calls = [];
  const bridge = {
    request: async (method, p) => {
      calls.push(method);
      if (method === "bridge.info") return { version: "0.23.0" };
      if (method === "sector.find") return { sectors };
      if (method === "sector.nodes") {
        if (p.path.endsWith("c.streamingsector") && failC-- > 0) throw new Error("cannot read");
        return { items: nodes[p.path.toLowerCase()] ?? [] };
      }
      throw new Error(method);
    },
  };
  assert.equal(wv.worldIndexStatus(game, root).state, "none");

  // Stopped after the first sector: it is kept, the rest are not read.
  let n = 0;
  const first = await wv.buildWorldIndex(bridge, { gameDir: game, root, by: "unit", stopped: () => n++ >= 1 });
  assert.equal(first.stopped, true);
  assert.equal(first.readNow, 1);
  assert.equal(first.state, "partial");
  assert.equal(first.sectors, 3, "a path listed twice is one sector");
  assert.ok(!fs.existsSync(path.join(root, first.build, "build.lock")), "the lock goes when the build ends");

  // Goes on: b read, c fails once.
  const progress = [];
  const second = await wv.buildWorldIndex(bridge, { gameDir: game, root, onProgress: (p) => progress.push(p) });
  assert.equal(second.readNow, 1);
  assert.equal(second.failed, 1);
  assert.equal(second.state, "complete", "every sector read or failed");
  assert.equal(second.things, 5);
  assert.deepEqual(progress.map((p) => p.done), [1, 2, 3], "it starts from the sector it stopped at");
  assert.ok(progress.at(-1).msLeft !== undefined);

  // Built again: only the failed sector is read.
  calls.length = 0;
  const third = await wv.buildWorldIndex(bridge, { gameDir: game, root });
  assert.equal(third.readNow, 1);
  assert.equal(third.failed, 0);
  assert.equal(third.things, 6);
  assert.equal(calls.filter((c) => c === "sector.nodes").length, 1);
  assert.equal(third.bridge, "0.23.0");

  const index = wv.openWorldIndex(game, root);
  try {
    const near = index.findThings({ box: box([8, 8, 0], [12, 12, 1]) }).map((x) => `${x.id} ${x.role}`).sort();
    assert.deepEqual(near, ["base\\worlds\\a.streamingsector#0 detail", "base\\worlds\\b.streamingsector#0 detail"], "the box's things; a proxy never hidden up close is detail; a 5 km box is left out");
    const crates = index.findThings({ box: box([29, 19, 0], [31, 21, 1]) });
    assert.equal(crates.length, 1);
    assert.equal(crates[0].group, true, "an instanced mesh's box covers its copies");
    assert.equal(crates[0].resource, "base\\m\\crate.mesh");
    const junk = index.findThings({ box: box([39.5, 39.5, 0.5], [39.9, 39.9, 1]), margin: 0.5 });
    assert.deepEqual(junk.map((x) => [x.entry, x.byPosition, x.class]), [[2, true, "worldEntityNode"]], "no box: found by its position, with the margin");
    assert.equal(index.findThings({ box: box([540, 540, 0], [560, 560, 5]) }).length, 0, "a helper with no box is kept in things (counted in third.things), not in the R-tree");
    assert.deepEqual(index.findThings({ box: box([0, 0, 0], [64, 64, 64]), roles: ["helper"] }).length, 0, "roles filter: the 5 km collision box is left out, so no helper here");
    assert.equal(index.findThings({ box: box([0, 0, 0], [64, 64, 64]), roles: ["detail"] }).length, 4, "roles filter: a's three things and b's proxy shown near");
    // W2: Overlaps from the index gives what reading each sector gives; the index's left-out count per sector.
    assert.equal(index.leftOutIn("base\\worlds\\a.streamingsector"), 1, "a's 5 km collision box is left out");
    const cacheDir = path.join(tmp, "wi-overlaps");
    for (const opts of [{}, { helpers: true }, { margin: 30 }]) {
      let qRead, qIndex;
      const read = await wv.findOverlaps(bridge, "base\\worlds\\b.streamingsector", { cacheDir, ...opts, onQuery: (q) => (qRead = q) });
      const fromIndex = await wv.findOverlaps(bridge, "base\\worlds\\b.streamingsector", { cacheDir, ...opts, index, onQuery: (q) => (qIndex = q) });
      const strip = (ls) => ls.map((l) => ({ path: l.path.toLowerCase(), reach: l.reach, byPosition: l.byPosition, entries: [...l.entries].sort(), leftOut: l.leftOut }));
      assert.deepEqual(strip(fromIndex), strip(read), `the same layers from the index as read (${JSON.stringify(opts)})`);
      assert.equal(qRead.via, "streaming");
      assert.equal(qIndex.via, "index");
    }
  } finally {
    index.close();
  }

  // W3: every copy of a mesh, the lookup made once; a project's own sector stands in place of the game's.
  const status3 = wv.worldIndexStatus(game, root);
  let made = 0;
  assert.equal(await wv.prepareCopies(status3, () => made++), true);
  assert.equal(await wv.prepareCopies(status3, () => made++), true);
  assert.equal(made, 1, "the lookup is made once");
  const w3 = wv.openWorldIndex(game, root);
  try {
    const crate = "Base/M/crate.mesh";
    const all = await wv.findCopies(bridge, { index: w3, resource: crate, from: { sector: "base\\worlds\\a.streamingsector", entry: 1, copy: 1 } });
    assert.deepEqual([all.count, all.things, all.sectors.length, all.read, all.total], [3, 2, 1, 3, 3], "one crate and an instanced mesh's two");
    assert.deepEqual(all.sectors[0].things[1].places, [[20, 20, 0], [30.25, 20, 0]]);
    assert.deepEqual(wv.copyNames(all.sectors[0]), ["1.1", 0, "1.0"], "the copy it was asked on first");
    assert.deepEqual([all.sectors[0].kind, all.sectors[0].level, all.sectors[0].distance], ["exterior", 0, 0]);
    const own = { path: "base\\worlds\\b.streamingsector", root: "P" };
    const withOwn = { request: async (m, p) => (m === "sector.nodes" && p.root ? (p.path === own.path ? { items: [{ index: 7, node: 0, kind: "worldMeshNode", resource: "base\\m\\crate.mesh", transform: t(1, 2, 3) }] } : { items: [] }) : bridge.request(m, p)) };
    const two = await wv.findCopies(withOwn, { index: w3, resource: crate, own: [own], near: [1, 2, 0] });
    assert.deepEqual(two.sectors.map((s) => [s.sector, !!s.own, s.count, Math.round(s.distance)]), [[own.path, true, 1, 3], ["base\\worlds\\a.streamingsector", false, 3, 12]], "nearest first, the project's own sector read now");
    const gone = await wv.findCopies(withOwn, { index: w3, resource: crate, own: [{ path: "base\\worlds\\a.streamingsector", root: "P" }] });
    assert.equal(gone.count, 0, "a project's sector without it hides the game's");
    const broken = await wv.findCopies({ request: async () => { throw new Error("no"); } }, { index: w3, resource: crate, own: [{ path: "base\\worlds\\a.streamingsector", root: "P" }] });
    assert.deepEqual([broken.count, broken.failed.length], [3, 1], "one that cannot be read leaves the game's");
    assert.equal((await wv.findCopies(bridge, { index: w3, resource: "base\\m\\none.mesh" })).count, 0);
  } finally {
    w3.close();
  }

  // Another process building: refused; a lock left by a process that has gone is taken over.
  const lock = path.join(root, third.build, "build.lock");
  fs.writeFileSync(lock, JSON.stringify({ pid: process.pid, since: "now", by: "EDGEbuilder" }));
  await assert.rejects(wv.buildWorldIndex(bridge, { gameDir: game, root }), /being built by EDGEbuilder/);
  assert.equal(wv.worldIndexStatus(game, root).building?.by, "EDGEbuilder");
  fs.writeFileSync(lock, JSON.stringify({ pid: 2147483000, since: "then" }));
  assert.equal(wv.worldIndexStatus(game, root).building, undefined);

  // The archives change: stale until built again; every sector read again, nothing doubled.
  fs.writeFileSync(archive, "12345");
  const stale = wv.worldIndexStatus(game, root);
  assert.equal(stale.state, "stale");
  assert.match(stale.staleBecause, /archives changed/);
  const again = await wv.buildWorldIndex(bridge, { gameDir: game, root });
  assert.equal(again.readNow, 3);
  assert.equal(again.things, 6);
  assert.equal(again.state, "complete");

  // A new game build: this one has no index, the old one is named.
  fs.writeFileSync(exe, "exe, patched");
  const other = wv.worldIndexStatus(game, root);
  assert.equal(other.state, "stale");
  assert.equal(other.other.build, third.build);
  assert.notEqual(other.build, third.build);

  // Rebuild starts from nothing.
  const fresh = await wv.buildWorldIndex(bridge, { gameDir: game, root, rebuild: true });
  assert.equal(fresh.readNow, 3);
  assert.equal(fresh.things, 6);
});

// ---- Connect an Assistant, and the EDGE tools' button states ----

await check("the MCP server ships whole, goes to its place once, and only what changed goes again", () => {
  const a = require("../dist/assistant.js");
  const from = fileURLToPath(new URL("../dist/mcp", import.meta.url));
  for (const f of ["server.cjs", "scriptRunner.cjs", "scripts", "ThirdPartyNotices.txt"]) assert.ok(fs.existsSync(path.join(from, f)), f);
  const to = path.join(tmp, "REDcode mcp");
  const all = a.installServer(from, to);
  assert.ok(all > 3 && fs.existsSync(a.serverIn(to)));
  assert.equal(a.installServer(from, to), 0);
  fs.writeFileSync(a.serverIn(to), "an older one");
  assert.equal(a.installServer(from, to), 1);
  assert.ok(fs.readFileSync(a.serverIn(to)).equals(fs.readFileSync(path.join(from, "server.cjs"))));
  const entry = { command: "node", args: [a.serverIn(to)] };
  assert.deepEqual(JSON.parse(a.jsonEntry({ ...entry, env: {} })), { redcode: { command: "node", args: entry.args } });
});

await check("Connect an Assistant follows EDGEfx's pattern: the editor sees the server with no click", () => {
  const here = (f) => fileURLToPath(new URL(`../${f}`, import.meta.url));
  const pkg = JSON.parse(fs.readFileSync(here("package.json"), "utf8"));
  assert.deepEqual(pkg.contributes.mcpServerDefinitionProviders, [{ id: "redcode.mcp", label: "REDcode" }]);
  const menu = pkg.contributes.menus["view/title"].find((m) => m.command === "redcode.connectAssistant");
  assert.equal(menu.group, "z_assistant@1");
  assert.equal(pkg.contributes.commands.find((c) => c.command === "redcode.connectAssistant").title, "Connect an Assistant (MCP)...");
  const src = fs.readFileSync(here("src/connectAssistant.ts"), "utf8");
  assert.match(src, /registerMcpServerDefinitionProvider!\("redcode\.mcp"/);
  const at = ["`$(plug) Connect ${a.name}`", "`$(json) Copy the ${a.name} entry`", "`$(terminal) Copy the ${a.name} command`", '"$(json) Copy a JSON entry"', '"$(file) Reveal the server file"'].map((label) => src.indexOf(`label: ${label}`));
  assert.ok(at.every((n, i) => n > (at[i - 1] ?? 0)), "the rows, in the pattern's order");
  assert.match(fs.readFileSync(here("src/extension.ts"), "utf8"), /registerWithEditor\(context, log\)/);
});

await check("which assistants are found, how each is connected, and what connecting runs (EDGEfx's connect.ts)", async () => {
  const { addLine, connect, findAssistants, pluginWith, stateOf } = require("../dist/connect.js");
  const home = path.join(tmp, "connect-home");
  const put = (f, body) => {
    fs.mkdirSync(path.dirname(path.join(home, f)), { recursive: true });
    fs.writeFileSync(path.join(home, f), typeof body === "string" ? body : JSON.stringify(body));
  };
  // Stand-in commands: the ones named answer, and every line is noted. Never the real claude or codex.
  const commands = (answer, fail) => {
    const ran = [];
    return { ran, run: async (line, cwd) => (ran.push(cwd ? `${line} @ ${cwd}` : line), { ok: answer.some((c) => line.startsWith(`${c} `)) && !fail?.test(line), out: fail?.test(line) ? "refused\nmore" : "ok" }) };
  };
  const both = commands(["claude", "codex"]);
  const node = { command: "node", env: {} };
  const file = "C:\\Users\\x\\AppData\\Local\\REDcode\\mcp\\start.cjs";
  fs.mkdirSync(home, { recursive: true });
  assert.deepEqual(await findAssistants(home, commands([]).run), []);
  put(".codex/config.toml", '[mcp_servers.pencil]\ncommand = "x"\n\n[mcp_servers.redcode]\ncommand = "node"\n');
  assert.deepEqual((await findAssistants(home, commands([]).run)).map((a) => [a.id, a.cli, stateOf(a)]), [["codex", false, "connected"]]);
  put(".claude.json", { projects: { "E:/Mods/Proj": { mcpServers: { redcode: {} } } } });
  assert.deepEqual((await findAssistants(home, both.run, "e:\\mods\\proj\\")).map(stateOf), ["connected in this folder only", "connected"]);

  // The EDGE plugin carries redcode today: it counts when it is installed, turned on and has the server.
  const dir = path.join(home, ".claude", "plugins", "cache", "edge");
  put(".claude/plugins/installed_plugins.json", { version: 2, plugins: { "edge@edgemodders": [{ scope: "user", installPath: dir }] } });
  put(".claude/plugins/cache/edge/.claude-plugin/plugin.json", { name: "edge", mcpServers: { redcode: {} } });
  put(".claude/settings.json", { enabledPlugins: { "edge@edgemodders": false } });
  assert.equal(pluginWith(home, "redcode"), undefined, "not turned on");
  put(".claude/settings.json", { enabledPlugins: { "edge@edgemodders": true } });
  const twice = (await findAssistants(home, both.run, "E:\\Mods\\Proj"))[0];
  assert.equal(stateOf(twice), "connected twice: by the EDGE plugin (plugin:edge:redcode) and by an entry of its own in this folder");
  both.ran.length = 0;
  const said = await connect({ ...twice, connected: { ...twice.connected, user: true } }, both.run, node, file, "E:\\Mods\\Proj");
  assert.equal(said.copy, "claude mcp remove --scope user redcode\nclaude mcp remove --scope local redcode", "two lines: Windows PowerShell 5.1 refuses &&");
  const plugin = await connect({ ...twice, connected: { user: false, here: false, plugin: "plugin:edge:redcode" } }, both.run, node, file);
  assert.ok(!plugin.ok && !plugin.copy && /already connects REDcode to Claude Code/.test(plugin.said));
  assert.deepEqual(both.ran, [], "nothing is run beside a plugin");

  const done = await connect({ id: "claude", name: "Claude Code", cli: true, connected: { user: true, here: true } }, both.run, node, file, "E:\\Mods\\Proj");
  assert.ok(done.ok);
  assert.deepEqual(both.ran, ["claude mcp remove --scope user redcode", "claude mcp remove --scope local redcode @ E:\\Mods\\Proj", `claude mcp add --scope user redcode -- "node" "${file}"`]);
  assert.equal(addLine("codex", { command: "C:\\Code\\Code.exe", env: { ELECTRON_RUN_AS_NODE: "1" } }, file), `codex mcp add redcode --env ELECTRON_RUN_AS_NODE=1 -- "C:\\Code\\Code.exe" "${file}"`);
  const failed = await connect({ id: "codex", name: "Codex", cli: true, connected: { user: true, here: false } }, commands(["codex"], /mcp add/).run, node, file);
  assert.ok(!failed.ok && /didn't take the server: refused\. REDcode's earlier registration \(for every session\) was removed before/.test(failed.said));
});

await check("claude and codex are found off the PATH, and a message says REDcode's name once", async () => {
  const { spotsOf, titled, withCommands } = require("../dist/connect.js");
  const home = path.join(tmp, "connect-spots");
  const plain = async () => ({ ok: false, out: "" });
  assert.equal(await withCommands(home, plain), plain, "neither anywhere: the lines stay as they are");
  const [claude, codex] = [spotsOf(home).claude[0], spotsOf(home).codex[1]];
  for (const f of [claude, codex]) (fs.mkdirSync(path.dirname(f), { recursive: true }), fs.writeFileSync(f, ""));
  const ran = [];
  const run = await withCommands(home, async (line) => (ran.push(line), { ok: false, out: "" }));
  for (const line of ["claude --version", 'codex mcp add redcode -- "node" "x"', "node --version"]) await run(line);
  assert.deepEqual(ran.slice(-3), [`"${claude}" --version`, `"${codex}" mcp add redcode -- "node" "x"`, "node --version"]);
  assert.equal(titled("REDcode is connected twice."), "REDcode is connected twice.");
  assert.equal(titled("Codex didn't take it."), "REDcode: Codex didn't take it.");
});

await check("the five apps get REDcode's entry in their own settings file, after a backup, with every other entry kept", async () => {
  const { connect, findAssistants, stateOf } = require("../dist/connect.js");
  const home = path.join(tmp, "connect-apps");
  const at = { desktop: "AppData/Roaming/Claude/claude_desktop_config.json", gemini: ".gemini/settings.json", cursor: ".cursor/mcp.json", windsurf: ".codeium/windsurf/mcp_config.json", opencode: ".config/opencode/opencode.json" };
  const before = {
    desktop: { mcpServers: {}, preferences: { x: 1 } },
    gemini: { mcpServers: { pencil: { command: "p" } }, theme: "dark" },
    windsurf: { mcpServers: { redcode: { command: "old" } } },
    opencode: { $schema: "s", mcp: { pencil: { type: "local", command: ["p"], enabled: true } } },
  };
  for (const [id, f] of Object.entries(at)) {
    fs.mkdirSync(path.dirname(path.join(home, f)), { recursive: true });
    if (before[id]) fs.writeFileSync(path.join(home, f), JSON.stringify(before[id]));
  }
  const ran = [];
  const run = async (line) => (ran.push(line), { ok: false, out: "" });
  const file = "C:\\x\\REDcode\\mcp\\start.cjs";
  const found = await findAssistants(home, run);
  assert.deepEqual(found.map((a) => [a.id, stateOf(a)]), [["desktop", ""], ["gemini", ""], ["cursor", ""], ["windsurf", "connected"], ["opencode", ""]]);
  ran.length = 0;
  for (const a of found) {
    const had = before[a.id];
    const done = await connect(a, run, { command: "code", env: { ELECTRON_RUN_AS_NODE: "1" } }, file, undefined, "20261227120000");
    assert.ok(done.ok, done.said);
    const now = JSON.parse(fs.readFileSync(a.config, "utf8"));
    const key = a.id === "opencode" ? "mcp" : "mcpServers";
    const entry = a.id === "opencode" ? { type: "local", command: ["code", file], enabled: true, environment: { ELECTRON_RUN_AS_NODE: "1" } } : { command: "code", args: [file], env: { ELECTRON_RUN_AS_NODE: "1" } };
    assert.deepEqual(now, { ...had, [key]: { ...had?.[key], redcode: entry } }, a.id);
    const kept = `${a.config}.20261227120000.redcode-backup`;
    if (had) assert.deepEqual(JSON.parse(fs.readFileSync(kept, "utf8")), had, "the file as it was, kept");
    else assert.ok(!fs.existsSync(kept), "a new file: nothing to keep");
  }
  assert.deepEqual(ran, [], "no command is run for an app");
  assert.ok((await findAssistants(home, run)).every((a) => stateOf(a) === "connected"));
});

await check("an app's settings file that is not plain JSON or cannot be written stays as it was, with the entry to copy", async () => {
  const { connect, findAssistants } = require("../dist/connect.js");
  const home = path.join(tmp, "connect-refused");
  const run = async () => ({ ok: false, out: "" });
  const node = { command: "node", env: {} };
  const jsonc = path.join(home, ".config", "opencode", "opencode.jsonc");
  const cursor = path.join(home, ".cursor", "mcp.json");
  const gemini = path.join(home, ".gemini", "settings.json");
  const texts = new Map([[jsonc, '{\n  // mine\n  "mcp": {}\n}\n'], [cursor, '{"mcpServers":{"pencil":{}}}'], [gemini, '{"mcpServers":[1]}']]);
  for (const [f, text] of texts) (fs.mkdirSync(path.dirname(f), { recursive: true }), fs.writeFileSync(f, text));
  fs.chmodSync(cursor, 0o444); // read-only: the rename over it fails on Windows
  try {
    const found = await findAssistants(home, run);
    assert.deepEqual(found.map((a) => a.config), [gemini, cursor, jsonc]);
    const why = { gemini: /shape REDcode does not know/, cursor: /was not changed/, opencode: /not plain JSON/ };
    for (const a of found) {
      if (a.id === "cursor" && process.platform !== "win32") continue;
      const no = await connect(a, run, node, "C:\\x\\start.cjs", undefined, "s");
      assert.ok(!no.ok && why[a.id].test(no.said) && /"redcode"/.test(no.copy), no.said);
      assert.equal(fs.readFileSync(a.config, "utf8"), texts.get(a.config));
      assert.deepEqual(fs.readdirSync(path.dirname(a.config)), [path.basename(a.config)], "no backup and no temporary file left");
    }
  } finally {
    fs.chmodSync(cursor, 0o644);
  }
});

await check("an undone edit is no unsaved edit, unless the file was saved in between", () => {
  const { takeBack } = require("../dist/cr2wValues.js");
  const op = (value) => ({ op: "replace", path: "a", value });
  const [a, b, notA, notB] = [[op(1)], [op(2), op(3)], [op(0)], [op(1), op(1)]];
  const log = [...a, ...b];
  takeBack(log, b, notB);
  assert.deepEqual(log, a);
  takeBack(log, a, notA);
  assert.deepEqual(log, []);
  // Redone: they are unsaved again.
  takeBack(log, notA, a);
  assert.deepEqual(log, a);
  // Saved, then undone: the undo is what is unsaved, and its redo leaves nothing.
  log.length = 0;
  takeBack(log, a, notA);
  assert.deepEqual(log, notA);
  takeBack(log, notA, a);
  assert.deepEqual(log, []);
  // An edit that only looks the same is another one.
  log.push(op(1));
  takeBack(log, a, notA);
  assert.equal(log.length, 2);
});

await check("the button states are EDGEfx's file, the same in EDGEanim, on every page with a button", () => {
  const here = (f) => fileURLToPath(new URL(`../${f}`, import.meta.url));
  // A newer one is taken whole from EDGEfx, and this told its name.
  const sum = (f) => createHash("sha256").update(fs.readFileSync(here(f))).digest("hex");
  assert.equal(sum("media/buttons.css"), "014031eb31d0ffa14fc90e259652c45c7523f537c8aab28f2f9d4d82e4fa29a5");
  for (const f of ["buttons.css", "buttons.js", "typing.js"]) assert.equal(sum(`media/${f}`), sum(`../edgeanim/media/${f}`));
  for (const f of fs.readdirSync(here("src")).filter((x) => x.endsWith(".ts"))) {
    const text = fs.readFileSync(here(`src/${f}`), "utf8");
    if (/<(!doctype html|!DOCTYPE html)>/.test(text)) assert.match(text, /\$\{button(Links|Inline)\(/, f);
  }
  // A transition would smear the flash.
  for (const f of ["media/cr2w/editor.css", "media/audio/player.css", "media/tweakdb/record.css", "src/lipsyncPage.ts", "../edgeanim/media/create.css"]) assert.doesNotMatch(fs.readFileSync(here(f), "utf8"), /^\s*[^\n{]*button[^\n{]*\{[^}]*transition/m, f);
});

// ---- The animation view's pair: what a click can take, and the Pair tab over a stand-in page ----

await check("picking a bone beside the other person of a pair", () => {
  const { coveredFrom } = require("../dist/bonePick.js");
  // Not under the pointer, or not drawn (Body off): nothing is covered.
  assert.equal(coveredFrom(null, true, 2), Infinity);
  assert.equal(coveredFrom(null, false, null), Infinity);
  // Both bodies drawn: the one in front is clicked.
  assert.equal(coveredFrom(3, true, 2), Infinity);
  assert.equal(coveredFrom(1, true, 2), 0);
  assert.equal(coveredFrom(1, true, null), 0);
  // This clip's joints without its body: those in front of the other person can be taken, those behind cannot.
  assert.equal(coveredFrom(3, false, null), 3);
});

/** The Pair tab on as much of a page as it uses: elements that hold children and hear events, and one that has the keyboard. */
function pairTab() {
  class El {
    constructor(tag) {
      Object.assign(this, { tag, type: "", value: "", title: "", textContent: "", children: [], parent: null, heard: [], classList: { add() {}, toggle() {} } });
    }
    append(...kids) {
      for (const k of kids) {
        this.children.push(k);
        k.parent = this;
      }
    }
    replaceChildren(...kids) {
      for (const k of this.children) k.parent = null;
      this.children = [];
      this.append(...kids);
    }
    contains(x) {
      for (let e = x; e; e = e.parent) if (e === this) return true;
      return false;
    }
    addEventListener(type, run) {
      this.heard.push([type, run]);
    }
    fire(type, init = {}) {
      const e = { target: this, preventDefault: () => (e.prevented = true), stopPropagation() {}, stopImmediatePropagation() {}, ...init };
      for (let at = this; at; at = at.parent) for (const [t, run] of at.heard) if (t === type) run(e);
      return e;
    }
    all() {
      return [this, ...this.children.flatMap((c) => c.all())];
    }
  }
  const page = new El("body");
  const windowHeard = [];
  // An element taken off the page does not have the keyboard any more, as in a browser.
  let focused = null;
  globalThis.document = { createElement: (tag) => new El(tag), createTextNode: (text) => Object.assign(new El("#text"), { textContent: text }), get activeElement() { return focused && page.contains(focused) ? focused : page; } };
  globalThis.window = { addEventListener: (type, run) => windowHeard.push([type, run]), removeEventListener() {} };
  globalThis.Option = class extends El {};
  const { pairPanel } = require("../dist/animPair.js");

  const place = { right: 0, forward: 1, up: 0, turn: 180 };
  const person = (name) => ({ name, rig: "man_base.rig", who: "Man (average)", seconds: 2, gone: false });
  const t = {
    /** The pair on disk, changed here or in the other tab. */
    disk: { id: "p", name: "wave", me: 0, people: [person("lead"), person("second")], place, bodies: [{ id: "p", label: "Man", clip: "second" }], changes: 1, more: true },
    saved: [],
    busy: null,
    drawn: null,
    hidden: 0,
    person: async () => ({ glb: new ArrayBuffer(0), rig: "man_base.rig", name: "second", steps: [], draft: false }),
    show: async () => undefined,
  };
  const api = {
    info: async () => t.disk,
    person: () => t.person(),
    change: async (next) => {
      t.saved.push(next);
      return (t.disk = { ...t.disk, ...next, endAsBegan: next.endAsBegan ?? undefined });
    },
  };
  const view = {
    seconds: () => 2,
    now: () => 0.5,
    shownSeconds: () => 2,
    points: () => [],
    reach: (list) => list.map(() => ({ miss: 0, at: 0 })),
    show: async (_, matrix) => {
      await t.show();
      t.drawn = matrix;
    },
    move: (matrix) => (t.drawn = matrix),
    hide: () => {
      t.hidden++;
      t.drawn = null;
    },
    busy: (text) => (t.busy = text),
    hold() {}, frame() {}, lanes() {}, say() {}, seek() {},
  };
  const panel = pairPanel(api, view);
  page.append(panel.box);
  const find = (title) => panel.box.all().find((e) => e.title.startsWith(title));
  return Object.assign(t, {
    panel,
    find,
    /** Types into a box and, unless it is left there, enters it. */
    type: (title, value, entered = true) => {
      const named = find(title);
      const box = named.children.find((c) => c.tag === "input") ?? named;
      for (const [type, run] of windowHeard) if (type === "pointerdown") run({ target: box });
      focused = box;
      box.value = value;
      box.fire("input");
      if (entered) box.fire("change");
      return box;
    },
    /** Whether the Pair tab took the Ctrl+Z. */
    undo: () => {
      const e = { key: "z", ctrlKey: true, preventDefault: () => (e.taken = true), stopImmediatePropagation() {} };
      for (const [type, run] of windowHeard) if (type === "keydown") run(e);
      return !!e.taken;
    },
  });
}
const settled = () => new Promise((r) => setTimeout(r, 5));
/** A promise and the way to keep it. */
const later = () => {
  let done;
  const wait = new Promise((r) => (done = r));
  return { wait, done };
};

await check("pair tab: Undo, and no Undo over what the other person's tab changed since", async () => {
  const t = pairTab();
  await t.panel.refresh();
  t.type("Metres ahead", "1.5");
  await settled();
  // The other clip changed, not the pair: Undo is still there.
  await t.panel.refresh();
  assert.ok(t.undo());
  await settled();
  assert.deepEqual(t.saved.map((s) => s.place.forward), [1.5, 1]);
  // Swap Lead, or a mark, in the other tab: the whole pair kept for Undo is from before it.
  for (const change of [{ me: 1, place: { right: 0, forward: 1.5, up: 0, turn: 180 } }, { marks: [{ id: "m", name: "hit", at: 1 }] }]) {
    t.type("Metres ahead", String(1 + t.saved.length / 10));
    await settled();
    t.disk = { ...t.disk, ...change };
    await t.panel.refresh();
    const had = t.saved.length;
    t.undo();
    await settled();
    assert.equal(t.saved.length, had);
  }
});

await check("pair tab: taken apart while the other person loads, the wait and the person go", async () => {
  for (const at of ["person", "show"]) {
    const t = pairTab();
    const { wait, done } = later();
    const was = t[at];
    t[at] = async () => {
      await wait;
      return was();
    };
    const first = t.panel.refresh(true);
    await settled();
    assert.equal(t.busy, "Loading second…", at);
    t.disk = null;
    await t.panel.refresh();
    assert.equal(t.busy, null, at);
    done();
    await first;
    assert.equal(t.busy, null, at);
    assert.equal(t.drawn, null, at);
  }
});

await check("pair tab: the other person moved while their clip is read again stays where they were put", async () => {
  for (const at of ["person", "show"]) {
    const t = pairTab();
    await t.panel.refresh();
    const { wait, done } = later();
    const was = t[at];
    t[at] = async () => {
      await wait;
      return was();
    };
    const again = t.panel.refresh();
    await settled();
    t.type("Metres ahead", "2");
    done();
    await again;
    assert.equal(t.drawn[14], -2, at);
  }
  // Moved while the pair itself is asked for: the answer is from before the move.
  const t = pairTab();
  await t.panel.refresh();
  const again = t.panel.refresh();
  t.type("Metres ahead", "2");
  await again;
  assert.equal(t.drawn[14], -2);
  assert.ok(t.undo());
  assert.equal(t.drawn[14], -1);
});

await check("pair tab: Ctrl+Z in a name being typed is the box's own", async () => {
  const t = pairTab();
  await t.panel.refresh();
  t.type("Metres ahead", "1.5");
  await settled();
  const box = t.type("Its name, as the script gets it: hit", "gra", false);
  assert.ok(!t.undo());
  assert.equal(t.saved.length, 1);
  // Entered: the mark is added, the box is gone with the old drawing, and Ctrl+Z takes the mark out.
  box.fire("keydown", { key: "Enter" });
  await settled();
  assert.deepEqual(t.saved.at(-1).marks.map((m) => m.name), ["gra"]);
  assert.ok(t.undo());
  await settled();
  assert.deepEqual(t.saved.at(-1).marks, []);
});
for (const name of ["document", "window", "Option"]) delete globalThis[name];

// ---- Search and Filter in Game Assets and Project (the owner's rule of 2026-12-20) ----
// dist/treeFilter.js: the path filter with * and ?; dist/assetHits.js: the search's words, the hits' tree, items. The header and
// the empty text are viewSearchFilter.ts's, checked above.

const tf = require("../dist/treeFilter.js");
const ah = require("../dist/assetHits.js");

await check("filter: every typed word, in any order, case and slashes not mattering; * and ? kept", () => {
  const f = tf.compileFilter("  MESH osprey ");
  assert.equal(f.pattern, "MESH osprey");
  assert.equal(f.seed, "osprey");
  assert.ok(f.test("ep1\\weapons\\nokota_osprey\\w_osprey.mesh"));
  assert.ok(f.test("ep1/weapons/nokota_osprey/w_osprey.MESH"));
  assert.ok(!f.test("ep1\\weapons\\nokota_osprey\\w_osprey.xbm"), "both words are needed");
  const w = tf.compileFilter("ep1/weapons/*.mesh");
  assert.ok(w.test("ep1\\weapons\\a.mesh") && !w.test("ep1\\weapons\\a.mesh.json"));
  assert.equal(tf.compileFilter("   "), undefined, "an empty filter is no filter");
});

await check("search words: loose words in any order, partial names, the longest word as the seed", () => {
  const s = ah.searchWords(" osp  MESH ");
  assert.equal(s.query, "osp  MESH");
  assert.deepEqual(s.words, ["osp", "mesh"]);
  assert.equal(s.seed, "mesh");
  assert.ok(s.test("ep1\\weapons\\nokota_osprey\\w_osprey.mesh"));
  assert.ok(!s.test("ep1\\weapons\\nokota_osprey\\w_osprey.xbm"));
  assert.ok(ah.searchWords("base/vehicles").test("base\\vehicles\\a.ent"), "/ and \\ are the same");
  assert.equal(ah.searchWords(""), undefined);
});

await check("hits' tree: folders folded where a chain has one child, counts, files sorted", () => {
  const f = (name) => ({ name, archive: "basegame_1.archive", size: 1, hash: "1" });
  const index = ah.indexFiles([f("ep1\\weapons\\firearms\\b.mesh"), f("ep1\\weapons\\firearms\\a.mesh"), f("base\\x\\c.xbm"), f("top.json")]);
  const root = ah.folderChildren(index, "");
  assert.deepEqual(root.folders.map((r) => [r.name, r.path, r.files]), [["base\\x", "base\\x", 1], ["ep1\\weapons\\firearms", "ep1\\weapons\\firearms", 2]]);
  assert.deepEqual(root.files.map((x) => x.name), ["top.json"]);
  assert.deepEqual(ah.folderChildren(index, "EP1\\Weapons\\Firearms").files.map((x) => x.name), ["ep1\\weapons\\firearms\\a.mesh", "ep1\\weapons\\firearms\\b.mesh"], "case does not matter");
  assert.deepEqual(ah.folderChildren(index, "nowhere"), { folders: [], files: [] });
  assert.equal(index.get("").count, 4);
});

await check("item hits under a filter: by in-game name or TweakDB id only", () => {
  const item = { id: "Items.Jacket_01_basic_01", name: "Leather Jacket", entityName: "", appearanceName: "", slot: "OuterChest" };
  assert.equal(ah.itemPasses(undefined, item), true, "no filter: every item");
  assert.equal(ah.itemPasses(tf.compileFilter("leather"), item), true, "by name");
  assert.equal(ah.itemPasses(tf.compileFilter("jacket_01"), item), true, "by id");
  assert.equal(ah.itemPasses(tf.compileFilter("leather jacket_01"), item), true, "one word in the name, one in the id");
  assert.equal(ah.itemPasses(tf.compileFilter("t1_jacket"), item), false, "a mesh's path does not count: no meshes are read for the filter");
  assert.equal(ah.itemPasses(tf.compileFilter("leather"), { ...item, name: null }), false, "an item with no name is not matched by a name");
  assert.equal(ah.itemPasses(tf.compileFilter("items.jacket"), { ...item, name: null }), true, "an item with no name goes by its id");
});

await check("Game Assets and Project: the rule's titles, icons and buttons shown only while each state is on", () => {
  const pkg = JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  const cmd = (id) => pkg.contributes.commands.find((c) => c.command === id);
  const titles = { "redcode.filterAssets": ["Filter...", "$(filter)"], "redcode.clearAssetsFilter": ["Clear the Filter", "$(clear-all)"], "redcode.searchGameFiles": ["Search...", "$(search)"], "redcode.clearAssetsSearch": ["Clear the Search", "$(clear-all)"], "redcode.filterProject": ["Filter...", "$(filter)"], "redcode.clearProjectFilter": ["Clear the Filter", "$(clear-all)"] };
  for (const [id, [title, icon]] of Object.entries(titles)) {
    assert.equal(cmd(id)?.title, title, id);
    assert.equal(cmd(id)?.icon, icon, id);
    assert.equal(cmd(id)?.category, "REDcode", id);
  }
  const titleBar = (id) => pkg.contributes.menus["view/title"].find((m) => m.command === id)?.when ?? "";
  assert.match(titleBar("redcode.clearAssetsFilter"), /view == redcode\.assets && redcode\.assetsFiltered/);
  // One Clear at a time, in one place: the filter's while a filter is on, then the search's (the owner, 2026-12-23).
  const entry = (id) => pkg.contributes.menus["view/title"].find((m) => m.command === id);
  for (const [search, filter, on] of [["redcode.clearAssetsSearch", "redcode.clearAssetsFilter", "redcode.assets"], ["redcode.clearLocKeySearch", "redcode.clearLocKeysFilter", "redcode.lockeys"]]) {
    assert.equal(entry(search).when, `view == ${on} && ${on}Searched && !${on}Filtered`);
    assert.equal(entry(search).group, entry(filter).group);
  }
  for (const c of pkg.contributes.commands) if (/^Clear the (Filter|Search)$/.test(c.title)) assert.equal(c.icon, "$(clear-all)", c.command);
  // Directly right of the funnel (the owner, 2026-12-23): the same number would sort by title, Clear first.
  for (const p of [pkg, JSON.parse(fs.readFileSync(new URL("../../edgeanim/package.json", import.meta.url), "utf8"))]) {
    const bar = p.contributes.menus["view/title"].map((m) => ({ title: p.contributes.commands.find((c) => c.command === m.command)?.title ?? "", view: /view == ([\w.]+)/.exec(m.when)?.[1], order: Number(/^navigation@([\d.]+)$/.exec(m.group ?? "")?.[1]) })).filter((m) => !Number.isNaN(m.order));
    for (const c of bar.filter((m) => /^Clear the (Filter|Search)$/.test(m.title))) {
      const funnel = bar.find((m) => m.view === c.view && m.title === "Filter...");
      assert.ok(c.order > funnel.order, `${c.view}: ${c.title} right of the funnel`);
      assert.deepEqual(bar.filter((m) => m.view === c.view && m.order > funnel.order && m.order <= c.order && !/^Clear the /.test(m.title)).map((m) => m.title), [], `${c.view}: nothing between`);
    }
  }
  // The funnel is filled while the view's filter is on (the owner, 2026-12-25): a second command in the same place.
  for (const [id, on] of [["redcode.filterAssets", "redcode.assetsFiltered"], ["redcode.filterProject", "redcode.projectFiltered"], ["redcode.filterTweakDB", "redcode.tweakdbFiltered"], ["redcode.filterLocKeys", "redcode.lockeysFiltered"], ["redcode.library.filter", "redcode.libraryFiltered"]]) {
    assert.equal(cmd(`${id}On`)?.icon, "$(filter-filled)", id);
    assert.equal(cmd(`${id}On`).title, "Filter...", id);
    assert.equal(entry(`${id}On`).group, entry(id).group, id);
    assert.ok(entry(id).when.endsWith(` && !${on}`), id);
    assert.equal(entry(`${id}On`).when, entry(id).when.replace(`!${on}`, on), id);
    assert.equal(pkg.contributes.menus.commandPalette.find((m) => m.command === `${id}On`)?.when, "false", id);
  }
  // The magnifier is filled while a search is on (the owner, 2026-12-28), the same way, with EDGEweb's icon font.
  for (const [id, on] of [["redcode.searchGameFiles", "redcode.assetsSearched"], ["redcode.searchLocKeys", "redcode.lockeysSearched"]]) {
    assert.equal(cmd(id).icon, "$(search)", id);
    assert.equal(cmd(`${id}On`)?.icon, "$(redcode-search-filled)", id);
    assert.equal(cmd(`${id}On`).title, cmd(id).title, id);
    assert.equal(entry(`${id}On`).group, entry(id).group, id);
    assert.ok(entry(id).when.endsWith(` && !${on}`), id);
    assert.equal(entry(`${id}On`).when, entry(id).when.replace(`!${on}`, on), id);
    assert.equal(pkg.contributes.menus.commandPalette.find((m) => m.command === `${id}On`)?.when, "false", id);
  }
  const icon = pkg.contributes.icons["redcode-search-filled"].default;
  assert.equal(icon.fontCharacter, "\\E001");
  assert.ok(fs.statSync(new URL(`../${icon.fontPath}`, import.meta.url)).size > 0, "the icon font is in the extension");
  assert.match(titleBar("redcode.clearProjectFilter"), /view == redcode\.project && redcode\.projectFiltered/);
  assert.match(titleBar("redcode.searchGameFiles"), /view == redcode\.assets/);
  assert.ok(!pkg.contributes.menus["view/title"].some((m) => m.command === "redcode.searchGameFiles" && /redcode\.project\b/.test(m.when)), "the Project view has no Search");
});

await check("one palette shape: the views' buttons stay off the palette; each view has a named way in from anywhere", () => {
  const pkg = JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  const cmd = (id) => pkg.contributes.commands.find((c) => c.command === id);
  const palette = (id) => pkg.contributes.menus.commandPalette.find((m) => m.command === id)?.when;
  const titleBar = (id) => pkg.contributes.menus["view/title"].find((m) => m.command === id)?.when ?? "";
  // The title bar's commands, by view: the rule's four titles, none in the palette.
  const buttons = {
    "redcode.assets": { "redcode.filterAssets": "Filter...", "redcode.clearAssetsFilter": "Clear the Filter", "redcode.searchGameFiles": "Search...", "redcode.clearAssetsSearch": "Clear the Search" },
    "redcode.project": { "redcode.filterProject": "Filter...", "redcode.clearProjectFilter": "Clear the Filter" },
    "redcode.tweakdb": { "redcode.filterTweakDB": "Filter...", "redcode.clearTweakDBFilter": "Clear the Filter" },
    "redcode.lockeys": { "redcode.filterLocKeys": "Filter...", "redcode.clearLocKeysFilter": "Clear the Filter", "redcode.searchLocKeys": "Search...", "redcode.clearLocKeySearch": "Clear the Search" },
    "redcode.library": { "redcode.library.filter": "Filter...", "redcode.library.clearFilter": "Clear the Filter" },
  };
  for (const [view, ids] of Object.entries(buttons))
    for (const [id, title] of Object.entries(ids)) {
      assert.equal(cmd(id)?.title, title, id);
      assert.ok(titleBar(id).startsWith(`view == ${view}`), `${id} is on ${view}'s title bar`);
      assert.equal(palette(id), "false", `${id} is off the palette`);
    }
  // The palette's ways in, named for the view.
  const named = {
    "redcode.filterAssetsFromPalette": "Filter Game Assets...",
    "redcode.searchGameFilesFromPalette": "Search Game Files...",
    "redcode.filterProjectFromPalette": "Filter the Project...",
    "redcode.filterTweakDBFromPalette": "Filter TweakDB...",
    "redcode.searchLocKeysFromPalette": "Search LocKeys...",
    "redcode.filterLocKeysFromPalette": "Filter LocKeys...",
    "redcode.library.filterFromPalette": "Filter the Library...",
  };
  const code = ["extension.ts", "locView.ts", "libraryView.ts", "tweakView.ts"].map((f) => fs.readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8")).join("\n");
  for (const [id, title] of Object.entries(named)) {
    assert.equal(cmd(id)?.title, title, id);
    // No when clause shows it always (the Library's, which brings the view forward even before a Library is set up).
    assert.ok(palette(id) !== "false" && !/focusedView/.test(palette(id) ?? ""), `${id} shows from anywhere (${palette(id)})`);
    assert.ok(code.includes(`"${id}"`), `${id} is registered`);
  }
});

// ---- Actions on a clicked part of the 3D view (REDcode issue #57, from EDGEfab's GM3) ----

{
  const ps = require("../dist/partSelection.js");
  const rows = [{ id: "door", material: "metal" }, { id: "trim", material: "metal" }, { id: "glass", material: "glass" }, { id: "note" }];
  const parts = [{ submesh: 0, material: "metal" }, { submesh: 1, material: "glass" }, { submesh: 2, material: "metal" }];

  await check("the 3D view's selection: what a row and a part mark (#64)", () => {
    assert.deepEqual(ps.chosen(null, rows, parts), { rows: [], submeshes: [] });
    assert.deepEqual(ps.chosen({ row: "door" }, rows, parts), { rows: ["door"], submeshes: [0, 2] });
    assert.deepEqual(ps.chosen({ submesh: 2 }, rows, parts), { rows: ["door", "trim"], submeshes: [2] });
    // A row with no material, a row that is gone, a submesh not at this level of detail.
    assert.deepEqual(ps.chosen({ row: "note" }, rows, parts), { rows: ["note"], submeshes: [] });
    assert.deepEqual(ps.chosen({ row: "gone" }, rows, parts), { rows: [], submeshes: [] });
    assert.deepEqual(ps.chosen({ submesh: 9 }, rows, parts), { rows: [], submeshes: [] });
  });

  await check("the 3D view's selection: a click on what is marked already clears it", () => {
    assert.deepEqual(ps.choose(null, { row: "door" }, rows, parts), { row: "door" });
    assert.equal(ps.choose({ row: "door" }, { row: "door" }, rows, parts), null);
    // The glass is one row and one part: its part clears what its row selected.
    assert.equal(ps.choose({ row: "glass" }, { submesh: 1 }, rows, parts), null);
    // One of the metal parts narrows the row's selection.
    assert.deepEqual(ps.choose({ row: "door" }, { submesh: 0 }, rows, parts), { submesh: 0 });
    assert.equal(ps.choose({ row: "door" }, null, rows, parts), null);
  });

  await check("the 3D view's Submeshes: the start all names share is left out", () => {
    assert.equal(ps.sharedStart(["neon_box_front", "neon_box_body", "neon_box_back"]), "neon_box_");
    assert.equal(ps.sharedStart(["neon_box_front", "neon_box_front", "neon_box_frame"]), "neon_box_");
    assert.equal(ps.sharedStart(["metal1", "metal2"]), "");
    assert.equal(ps.sharedStart(["box_", "box_door"]), "");
    assert.equal(ps.sharedStart(["box", "box_door"]), "");
    assert.equal(ps.sharedStart(["neon_box", "neon_box"]), "");
    assert.equal(ps.sharedStart([]), "");
  });

  await check("the 3D view's selection: the keys that move it", () => {
    assert.deepEqual(["ArrowDown", "ArrowUp", "Home", "End", " "].map((k) => ps.step(k, 1, 3)), [2, 0, 0, 2, undefined]);
    assert.deepEqual([ps.step("ArrowDown", -1, 3), ps.step("ArrowUp", -1, 3), ps.step("ArrowDown", 2, 3), ps.step("End", 0, 0)], [0, 2, 2, undefined]);
  });
}

{
  const pa = require("../dist/partActions.js");

  await check("part actions: openModel's list is checked and trimmed", () => {
    assert.deepEqual(pa.checkPartActions([{ id: " edgefab.gameMaterial ", label: " Use a Game Material... " }]), [{ id: "edgefab.gameMaterial", label: "Use a Game Material..." }]);
    assert.deepEqual(pa.checkPartActions([]), []);
    assert.throws(() => pa.checkPartActions("edgefab.gameMaterial"), /a list of \{ id, label \}/);
    assert.throws(() => pa.checkPartActions([{ id: "a" }]), /partActions\[0\] needs a label/);
    assert.throws(() => pa.checkPartActions([{ id: "", label: "A" }]), /partActions\[0\] needs an id/);
    assert.throws(() => pa.checkPartActions([{ id: "a", label: "A" }, { id: "a", label: "B" }]), /two partActions have the id a/);
    assert.throws(() => pa.checkPartActions(Array.from({ length: 13 }, (_, i) => ({ id: `a${i}`, label: "A" }))), /at most 12/);
  });

  await check("part actions: the menu has the part's material on top, then the actions in order", () => {
    const actions = [{ id: "edgefab.gameMaterial", label: "Use a Game Material..." }, { id: "edgefab.decal", label: "Place a Decal Here" }];
    assert.deepEqual(pa.partMenu({ material: "vending_box_door", submesh: 2 }, actions), { heading: "vending_box_door", detail: "Submesh 2", items: actions });
    // A part with no material name (three.js gives "default") is named by its submesh.
    assert.deepEqual(pa.partMenu({ material: "default", submesh: 3 }, actions).heading, "Submesh 3");
    assert.deepEqual(pa.partMenu({ material: "", submesh: 0 }, []).detail, "No material name");
  });

  await check("part actions: the point in the model's space, through the root's inverse and back to the game's axes", () => {
    const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    assert.deepEqual(pa.modelPoint([1, 2, 3], identity, "gltf"), { x: 1, y: 2, z: 3 });
    // A root moved by (1, 2, 3) and scaled 2: its inverse, column-major, takes the world's (3, 4, 5) to (1, 1, 1).
    const inverse = [0.5, 0, 0, 0, 0, 0.5, 0, 0, 0, 0, 0.5, 0, -0.5, -1, -1.5, 1];
    assert.deepEqual(pa.modelPoint([3, 4, 5], inverse, "gltf"), { x: 1, y: 1, z: 1 });
    // A root turned 90 degrees about Y (x to -z): the world's (0, 0, -2) is the model's (2, 0, 0).
    const turned = [0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 0, 1];
    assert.deepEqual(pa.modelPoint([0, 0, -2], turned, "gltf"), { x: 2, y: 0, z: 0 });
    // A .mesh: WolvenKit's export wrote the game's (x, y, z) as (x, z, -y); the game's (1, -3, 2) came back.
    assert.deepEqual(pa.modelPoint([1, 2, 3], identity, "game"), { x: 1, y: -3, z: 2 });
    // No -0, and float dust rounded to a micrometre.
    assert.deepEqual(pa.modelPoint([0.1 + 0.2, 0, 0], identity, "game"), { x: 0.3, y: 0, z: 0 });
  });

  await check("part actions: the event is made from a pick of one of the file's actions only", () => {
    const actions = [{ id: "edgefab.gameMaterial", label: "Use a Game Material..." }];
    const pick = { action: "edgefab.gameMaterial", material: "box_lid", submesh: 1, lod: 1, point: { x: 0.1, y: 0.85, z: -0.2 }, space: "gltf", extra: "dropped" };
    assert.deepEqual(pa.partEvent("C:\\props\\box\\view.glb", actions, pick), { file: "C:\\props\\box\\view.glb", action: "edgefab.gameMaterial", material: "box_lid", submesh: 1, lod: 1, point: { x: 0.1, y: 0.85, z: -0.2 }, space: "gltf" });
    assert.equal(pa.partEvent("f.glb", actions, { ...pick, action: "other.tool" }), undefined);
    assert.equal(pa.partEvent("f.glb", actions, { ...pick, point: { x: NaN, y: 0, z: 0 } }), undefined);
    assert.equal(pa.partEvent("f.glb", actions, null), undefined);
    assert.deepEqual(pa.partEvent("a.mesh", actions, { ...pick, space: "game", appearance: "default" }).appearance, "default");
  });

  await check("part actions: the calling extension is read off the call stack", () => {
    const exts = [
      { id: "edgemodders.redcode-cyberpunk", path: "C:\\Users\\m\\.vscode\\extensions\\edgemodders.redcode-cyberpunk-0.10.21" },
      { id: "edgemodders.edgefab", path: "C:\\Users\\m\\.vscode\\extensions\\edgemodders.edgefab-0.4.0" },
      { id: "edgemodders.edgemat", path: "C:\\Program Files (x86)\\tools\\edgemat" },
      { id: "outer.tool", path: "D:\\dev\\outer" },
      { id: "inner.tool", path: "D:\\dev\\outer\\packages\\inner" },
    ];
    const self = exts[0].path;
    const stack = (...frames) => ["Error", ...frames.map((f) => `    at ${f}`)].join("\n");
    const red = "callingExtension (c:\\Users\\m\\.vscode\\extensions\\edgemodders.redcode-cyberpunk-0.10.21\\dist\\extension.js:10:5)";
    assert.equal(pa.callerExtension(stack(red, "Object.openModel (c:\\Users\\m\\.vscode\\extensions\\edgemodders.redcode-cyberpunk-0.10.21\\dist\\extension.js:2:1)", "showProp (c:\\Users\\m\\.vscode\\extensions\\edgemodders.edgefab-0.4.0\\dist\\extension.js:1:200)"), exts, self), "edgemodders.edgefab");
    // A frame with no function name, a path with brackets in it, an async frame and a file URL.
    assert.equal(pa.callerExtension(stack(red, "C:\\Program Files (x86)\\tools\\edgemat\\out\\main.js:3:9"), exts, self), "edgemodders.edgemat");
    assert.equal(pa.callerExtension(stack(red, "async run (file:///c%3A/Users/m/.vscode/extensions/edgemodders.edgefab-0.4.0/dist/extension.mjs:4:2)"), exts, self), "edgemodders.edgefab");
    // An extension inside another's folder is told apart: the longest folder wins.
    assert.equal(pa.callerExtension(stack(red, "f (D:\\dev\\outer\\packages\\inner\\index.js:1:1)"), exts, self), "inner.tool");
    assert.equal(pa.callerExtension(stack(red, "f (D:\\dev\\outer\\index.js:1:1)"), exts, self), "outer.tool");
    // Only REDcode and VS Code on the stack: not told.
    assert.equal(pa.callerExtension(stack(red, "processTicksAndRejections (node:internal/process/task_queues:95:5)"), exts, self), undefined);
    assert.equal(pa.callerExtension(undefined, exts, self), undefined);
  });

  await check("part actions: an event goes only to the tool that opened the file, and follows openModel and closing", () => {
    const reg = new pa.PartActionRegistry();
    const got = { fab: [], mat: [], unknown: [] };
    const told = [];
    reg.listen("edgemodders.edgefab", (e) => got.fab.push(e));
    reg.listen("edgemodders.edgemat", (e) => got.mat.push(e));
    const stopWatch = reg.watch("C:\\Props\\Box\\VIEW.glb", (list) => told.push(list.map((a) => a.id)));
    const pick = (action) => ({ action, material: "box_lid", submesh: 1, lod: 1, point: { x: 0, y: 0, z: 0 }, space: "gltf" });
    reg.set("c:\\props\\box\\view.glb", "edgemodders.edgefab", [{ id: "edgefab.gameMaterial", label: "Use a Game Material..." }]);
    reg.set("c:\\props\\jacket.mesh", "edgemodders.edgemat", [{ id: "edgemat.open", label: "Open in EDGEmat" }]);
    assert.equal(reg.fire("C:/Props/Box/view.glb", pick("edgefab.gameMaterial")), 1);
    assert.equal(got.fab.length, 1);
    assert.equal(got.mat.length, 0);
    assert.equal(got.fab[0].file, "c:\\props\\box\\view.glb");
    // Another tool's action on this file is not one of its actions.
    assert.equal(reg.fire("c:\\props\\box\\view.glb", pick("edgemat.open")), 0);
    // A listener REDcode could not place hears every file's; so does every listener of a file whose opener it could not tell.
    const stop = reg.listen(undefined, (e) => got.unknown.push(e));
    reg.fire("c:\\props\\jacket.mesh", pick("edgemat.open"));
    assert.deepEqual([got.fab.length, got.mat.length, got.unknown.length], [1, 1, 1]);
    stop();
    reg.set("c:\\props\\anon.glb", undefined, [{ id: "x", label: "X" }]);
    assert.equal(reg.fire("c:\\props\\anon.glb", pick("x")), 2);
    // A second openModel replaces the list and tells the view; an empty one takes it away.
    reg.set("c:\\props\\box\\view.glb", "edgemodders.edgefab", [{ id: "edgefab.decal", label: "Place a Decal Here" }]);
    assert.equal(reg.fire("c:\\props\\box\\view.glb", pick("edgefab.gameMaterial")), 0);
    reg.set("c:\\props\\box\\view.glb", "edgemodders.edgefab", []);
    assert.deepEqual(reg.actions("c:\\props\\box\\view.glb"), []);
    // A listener that throws does not stop the others.
    reg.set("c:\\props\\box\\view.glb", "edgemodders.edgefab", [{ id: "a", label: "A" }]);
    const errors = [];
    reg.listen("edgemodders.edgefab", () => { throw new Error("boom"); });
    reg.listen("edgemodders.edgefab", (e) => got.fab.push(e));
    assert.equal(reg.fire("c:\\props\\box\\view.glb", pick("a"), (e) => errors.push(e.message)), 3);
    assert.deepEqual(errors, ["boom"]);
    // closeModel on the folder (or the tab closing) drops it, and the view hears that too.
    assert.equal(reg.drop("C:\\Props"), 3);
    assert.equal(reg.fire("c:\\props\\box\\view.glb", pick("a")), 0);
    assert.deepEqual(told, [["edgefab.gameMaterial"], ["edgefab.decal"], [], ["a"], []]);
    stopWatch();
    reg.set("c:\\props\\box\\view.glb", "edgemodders.edgefab", [{ id: "b", label: "B" }]);
    assert.equal(told.length, 5);
  });

  await check("part actions: the Opens Test's crate is a GLB of two parts, each its own material", () => {
    const { crateGlb } = require("../../../tools/test-extensions/opens-test/crate.js");
    const glb = crateGlb();
    assert.equal(glb.readUInt32LE(0), 0x46546c67);
    assert.equal(glb.readUInt32LE(4), 2);
    assert.equal(glb.readUInt32LE(8), glb.length);
    const jsonLength = glb.readUInt32LE(12);
    assert.equal(glb.readUInt32LE(16), 0x4e4f534a);
    const json = JSON.parse(glb.subarray(20, 20 + jsonLength).toString("utf8"));
    const binAt = 20 + jsonLength;
    assert.equal(glb.readUInt32LE(binAt + 4), 0x004e4942);
    const binLength = glb.readUInt32LE(binAt);
    assert.equal(json.buffers[0].byteLength, binLength);
    assert.deepEqual(json.materials.map((m) => m.name), ["crate_body", "crate_lid"]);
    assert.deepEqual(json.meshes.map((m) => m.primitives[0].material), [0, 1]);
    for (const v of json.bufferViews) assert.ok(v.byteOffset % 4 === 0 && v.byteOffset + v.byteLength <= binLength);
    for (const a of json.accessors) {
      const size = { VEC3: 12, SCALAR: 2 }[a.type];
      assert.equal(json.bufferViews[a.bufferView].byteLength, a.count * size);
    }
    // Every index points at one of its part's 24 vertices; the lid sits on the body (0.8 m) and is 0.1 m thick.
    const bin = glb.subarray(binAt + 8, binAt + 8 + binLength);
    for (const m of json.meshes) {
      const ix = json.accessors[m.primitives[0].indices];
      const view = json.bufferViews[ix.bufferView];
      for (let i = 0; i < ix.count; i++) assert.ok(bin.readUInt16LE(view.byteOffset + i * 2) < 24);
    }
    const lid = json.accessors[json.meshes[1].primitives[0].attributes.POSITION];
    assert.deepEqual([lid.min[1], lid.max[1]].map((n) => Math.round(n * 1000) / 1000), [0.8, 0.9]);
  });

  await check("part actions: both 3D views pass the tool's actions and send the pick", () => {
    const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
    const editor = read("media/cr2w/editor.js");
    assert.match(editor, /partActions: payload\.partActions/);
    assert.match(editor, /space: "game"/);
    assert.match(editor, /type: "partAction", pick/);
    const glbHost = read("src/meshViewer.ts");
    assert.match(glbHost, /onPartAction: \(pick\) => vscode\.postMessage\(\{ type: "partAction", pick \}\)/);
    assert.match(glbHost, /partActions\?\.drop\(full\)/);
    assert.match(read("src/cr2wEditor.ts"), /case "partAction":/);
    assert.match(read("media/cr2w/editor.css"), /\.partmenu button \{[^}]*border: 1px solid transparent/);
  });
}

// ---- A tool's section and live materials in the 3D view (REDcode issue #62, for EDGEfab's Match Materials) ----

{
  const ms = require("../dist/modelSection.js");
  const row = (over = {}) => ({ id: "lid", material: "crate_lid", label: "Lid", state: "waiting", ...over });

  await check("model section: a section is checked and trimmed, null takes it away", () => {
    assert.equal(ms.checkSection(null), null);
    const s = ms.checkSection({ title: " Match Materials ", text: "2 parts", progress: 0.5, buttons: [{ id: "stop", label: "Stop" }], rows: [row({ swatches: ["#A0B1C2"], extra: 1 })], other: true });
    assert.deepEqual(s, { title: "Match Materials", text: "2 parts", progress: 0.5, buttons: [{ id: "stop", label: "Stop" }], rows: [{ id: "lid", material: "crate_lid", label: "Lid", state: "waiting", swatches: ["#a0b1c2"] }] });
    assert.deepEqual(ms.checkSection({ title: "T" }), { title: "T" });
  });

  await check("model section: bad input is refused with what is wrong", () => {
    assert.throws(() => ms.checkSection("Match"), /an object \{ title/);
    assert.throws(() => ms.checkSection({}), /section\.title needs a string/);
    assert.throws(() => ms.checkSection({ title: "T", progress: 1.5 }), /section\.progress is a number from 0 to 1/);
    assert.throws(() => ms.checkSection({ title: "T", progress: NaN }), /from 0 to 1/);
    assert.throws(() => ms.checkSection({ title: "T", rows: [row({ state: "busy" })] }), /rows\[0\]\.state is one of waiting, working, done, kept, failed/);
    assert.throws(() => ms.checkSection({ title: "T", rows: [row({ swatches: ["red"] })] }), /swatches\[0\] is a colour as "#rrggbb"/);
    assert.throws(() => ms.checkSection({ title: "T", rows: [row({ swatches: ["#fff"] })] }), /#rrggbb/);
    assert.throws(() => ms.checkSection({ title: "T", rows: Array.from({ length: 65 }, (_, i) => row({ id: `r${i}` })) }), /at most 64/);
    assert.throws(() => ms.checkSection({ title: "T", buttons: Array.from({ length: 7 }, (_, i) => ({ id: `b${i}`, label: "B" })) }), /at most 6 buttons/);
    assert.throws(() => ms.checkSection({ title: "T", rows: [row({ buttons: Array.from({ length: 7 }, (_, i) => ({ id: `b${i}`, label: "B" })) })] }), /at most 6 buttons/);
    assert.throws(() => ms.checkSection({ title: "T", buttons: [{ id: "a", label: "A" }, { id: "a", label: "B" }] }), /two buttons have the id a/);
    assert.throws(() => ms.checkSection({ title: "T", rows: [row(), row()] }), /two rows have the id lid/);
    assert.throws(() => ms.checkSection({ title: "T", rows: [row({ pictures: [{ file: "C:\\pics\\notes.txt", label: "x" }] })] }), /pictures\[0\]\.file is an image file's absolute path/);
    assert.throws(() => ms.checkSection({ title: "T", rows: [row({ pictures: [{ file: "pics\\lid.png", label: "x" }] })] }), /absolute path/);
    assert.throws(() => ms.checkSection({ title: "T", rows: [row({ pictures: Array.from({ length: 5 }, () => ({ file: "C:\\p.png", label: "" })) })] }), /at most 4/);
    assert.deepEqual(ms.checkRow(row({ pictures: [{ file: "C:\\pics\\lid.PNG", label: " Picked " }, { file: "/home/m/a.webp" }] })).pictures, [{ file: "C:\\pics\\lid.PNG", label: "Picked" }, { file: "/home/m/a.webp", label: "" }]);
  });

  await check("model section: a picture is an image by its first bytes, not only its name", () => {
    assert.equal(ms.imageMime(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), "image/png");
    assert.equal(ms.imageMime(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0])), "image/jpeg");
    assert.equal(ms.imageMime(Buffer.from("GIF89a")), "image/gif");
    assert.equal(ms.imageMime(Buffer.from("RIFF\0\0\0\0WEBPVP8 ")), "image/webp");
    assert.equal(ms.imageMime(Buffer.from("<svg xmlns=")), undefined);
    assert.equal(ms.imageMime(Buffer.from("MZ\x90\0")), undefined);
  });

  await check("model section: an updated row takes its place by id, a new one goes at the end", () => {
    const s = ms.checkSection({ title: "T", rows: [row(), row({ id: "body", material: "crate_body", label: "Body" })] });
    const working = ms.checkRow(row({ state: "working", progress: 0.4 }));
    const merged = ms.mergeRow(s, working);
    assert.deepEqual(merged.rows.map((r) => [r.id, r.state]), [["lid", "working"], ["body", "waiting"]]);
    assert.equal(s.rows[0].state, "waiting");
    assert.deepEqual(ms.mergeRow(s, ms.checkRow(row({ id: "handle", label: "Handle" }))).rows.map((r) => r.id), ["lid", "body", "handle"]);
    const full = ms.checkSection({ title: "T", rows: Array.from({ length: 64 }, (_, i) => row({ id: `r${i}` })) });
    assert.throws(() => ms.mergeRow(full, ms.checkRow(row({ id: "r64" }))), /64 rows already/);
    assert.equal(ms.mergeRow(full, ms.checkRow(row({ id: "r3", state: "done" }))).rows[3].state, "done");
  });

  await check("model section: an event is made only from a button the section shows", () => {
    const s = ms.checkSection({ title: "T", buttons: [{ id: "stop", label: "Stop" }], rows: [row({ buttons: [{ id: "again", label: "Again" }] })] });
    assert.deepEqual(ms.modelEvent("C:\\p\\view.glb", s, { button: "stop" }), { file: "C:\\p\\view.glb", button: "stop" });
    assert.deepEqual(ms.modelEvent("f.glb", s, { button: "again", row: "lid", extra: 1 }), { file: "f.glb", button: "again", row: "lid" });
    assert.equal(ms.modelEvent("f.glb", s, { button: "again" }), undefined);
    assert.equal(ms.modelEvent("f.glb", s, { button: "stop", row: "lid" }), undefined);
    assert.equal(ms.modelEvent("f.glb", s, { button: "again", row: "body" }), undefined);
    assert.equal(ms.modelEvent("f.glb", null, { button: "stop" }), undefined);
    assert.equal(ms.modelEvent("f.glb", s, null), undefined);
  });

  const { flatPng } = require("../../../tools/test-extensions/opens-test/crate.js");
  const pngBytes = flatPng("#336699");
  const png64 = pngBytes.toString("base64");

  await check("model section: materials are a name to a material or null, converted for the page whole", () => {
    // Bytes, base64 with line breaks and a data: URI all come out as plain base64; unknown fields are left out.
    const wrapped = png64.replace(/(.{20})/g, "$1\r\n");
    assert.deepEqual(ms.checkModelMaterials({ crate_lid: { baseColor: pngBytes, normal: wrapped, roughness: `data:image/png;base64,${png64}`, opacity: 0.5, fidelity: "approximate", newField: 1 }, crate_body: null }), { crate_lid: { baseColor: png64, normal: png64, roughness: png64, opacity: 0.5, fidelity: "approximate" }, crate_body: null });
    assert.equal(ms.toBase64(Uint8Array.from([1, 2, 3, 4, 250])), Buffer.from([1, 2, 3, 4, 250]).toString("base64"));
    assert.equal(ms.toBase64(pngBytes), png64);
    const live = { version: 1, glsl: "void edgematSurface(vec2 uv, inout vec4 color, inout float roughness, inout float metalness, inout vec3 normal) {}", arrays: { layers: { layers: [pngBytes], colour: true } }, textures: { mask: { png: png64 } }, uniforms: { tint: [1, 0.5, 0.2], amount: 0.3 } };
    assert.deepEqual(ms.checkMaterial({ live }, "m").live, { version: 1, glsl: live.glsl, arrays: { layers: { layers: [png64], colour: true, repeat: true } }, textures: { mask: { png: png64, colour: false, repeat: true } }, uniforms: { tint: [1, 0.5, 0.2], amount: 0.3 } });
    assert.throws(() => ms.checkModelMaterials([]), /takes an object/);
    assert.throws(() => ms.checkModelMaterials(null), /takes an object/);
    assert.throws(() => ms.checkModelMaterials({ crate_lid: "red" }), /crate_lid is a material/);
    assert.throws(() => ms.checkModelMaterials({ "": {} }), /1 to 500 characters/);
    assert.throws(() => ms.checkModelMaterials(Object.fromEntries(Array.from({ length: 257 }, (_, i) => [`m${i}`, null]))), /at most 256/);
    // What is wrong is said, not dropped.
    assert.throws(() => ms.checkModelMaterials({ lid: { baseColor: "not base64!" } }), /lid\.baseColor is not base64/);
    assert.throws(() => ms.checkModelMaterials({ lid: { baseColor: "SGVsbG8gd29ybGQ=" } }), /lid\.baseColor is not a PNG, JPEG, GIF or WebP image/);
    assert.throws(() => ms.checkModelMaterials({ lid: { baseColor: Uint8Array.from([1, 2, 3]) } }), /not a PNG/);
    assert.throws(() => ms.checkModelMaterials({ lid: { baseColor: 7 } }), /lid\.baseColor is an image/);
    assert.throws(() => ms.checkModelMaterials({ lid: { opacity: "half" } }), /lid\.opacity is a number/);
    assert.throws(() => ms.checkModelMaterials({ lid: { fidelity: "great" } }), /lid\.fidelity is "approximate" or "checked"/);
    assert.throws(() => ms.checkModelMaterials({ lid: { live: { ...live, arrays: { x: null } } } }), /lid\.live\.arrays\.x is an object/);
    assert.throws(() => ms.checkModelMaterials({ lid: { live: { ...live, uniforms: { u: "1" } } } }), /lid\.live\.uniforms\.u is a number or a list of numbers/);
    assert.throws(() => ms.checkModelMaterials({ lid: { coatTint: { facing: [1, 1], grazing: [1, 1, 1], bias: 1 } } }), /coatTint\.facing is a list of three numbers/);
  });

  await check("model section: a bad material is refused before anything is kept", () => {
    const sessions = new ms.ModelSessions();
    const told = [];
    sessions.open("c:\\p\\m.glb", "a.tool");
    sessions.watch("c:\\p\\m.glb", (c) => told.push(c.type));
    sessions.setMaterials("c:\\p\\m.glb", "a.tool", { body: { baseColor: pngBytes } });
    assert.throws(() => sessions.setMaterials("c:\\p\\m.glb", "a.tool", { lid: { baseColor: png64 }, body: { live: { glsl: "x", arrays: { x: null } } } }), /body\.live\.arrays\.x is an object/);
    assert.deepEqual(sessions.materials("c:\\p\\m.glb"), { body: { baseColor: png64 } });
    assert.deepEqual(told, ["materials"]);
  });

  await check("model section: the picture cache keeps under its size, newest used last, and forgets a closed model's", () => {
    const cache = new ms.PictureCache(100);
    cache.set("a.png", "1", "x".repeat(40), "c:\\m1.glb");
    cache.set("b.png", "1", "y".repeat(40), "c:\\m2.glb");
    assert.equal(cache.get("a.png", "1", "c:\\m2.glb"), "x".repeat(40));
    assert.equal(cache.get("a.png", "2"), undefined);
    // Past 100 characters the oldest used goes first: b, since a was just read.
    cache.set("c.png", "1", "z".repeat(40), "c:\\m1.glb");
    assert.deepEqual([cache.get("b.png", "1"), cache.count, cache.bytes], [undefined, 2, 80]);
    // a is used by m1 and m2: closing m1 keeps it, closing m2 too lets it go; c was m1's alone.
    cache.forget("C:\\M1.glb");
    assert.deepEqual([cache.get("a.png", "1") !== undefined, cache.get("c.png", "1")], [true, undefined]);
    cache.forget("c:\\m2.glb");
    assert.deepEqual([cache.count, cache.bytes], [0, 0]);
    // A picture larger than the whole cache is not kept.
    cache.set("big.png", "1", "w".repeat(101));
    assert.equal(cache.count, 0);
  });

  await check("model section: only the opener changes and hears a file's view, closing drops it, opening again starts clean", () => {
    const sessions = new ms.ModelSessions();
    const told = [];
    const got = { fab: [], mat: [], unknown: [] };
    const file = "C:\\Props\\Box\\VIEW.glb";
    sessions.watch(file, (c) => told.push(c.type));
    assert.throws(() => sessions.setSection(file, "edgemodders.edgefab", { title: "T" }), /not open in a 3D tab of openModel's/);
    sessions.open(file, "edgemodders.edgefab");
    sessions.listen("edgemodders.edgefab", (e) => got.fab.push(e));
    sessions.listen("edgemodders.edgemat", (e) => got.mat.push(e));
    sessions.setSection("c:/props/box/view.glb", "edgemodders.edgefab", { title: "Match", buttons: [{ id: "stop", label: "Stop" }], rows: [row()] });
    assert.throws(() => sessions.setSection(file, "edgemodders.edgemat", null), /opened by edgemodders\.edgefab; only that extension/);
    assert.throws(() => sessions.updateRow(file, "edgemodders.edgemat", row()), /only that extension/);
    assert.throws(() => sessions.updateRow(file, "edgemodders.edgefab", row({ state: "busy" })), /state is one of/);
    sessions.updateRow(file, "edgemodders.edgefab", row({ state: "done", swatches: ["#336699"] }));
    assert.equal(sessions.section(file).rows[0].state, "done");
    // A section without rows changes the head and keeps the rows, and the view hears only the head; rows: [] clears them.
    const heads = [];
    const stopHeads = sessions.watch(file, (c) => c.type === "head" && heads.push(c.head));
    sessions.setSection(file, "edgemodders.edgefab", { title: "Match", text: "1 of 1", progress: 1, buttons: [{ id: "stop", label: "Stop" }] });
    stopHeads();
    assert.deepEqual([sessions.section(file).text, sessions.section(file).rows.length, sessions.section(file).rows[0].state], ["1 of 1", 1, "done"]);
    assert.deepEqual(heads, [{ title: "Match", text: "1 of 1", progress: 1, buttons: [{ id: "stop", label: "Stop" }] }]);
    sessions.setMaterials(file, "edgemodders.edgefab", { crate_lid: { baseColor: pngBytes }, crate_body: { baseColor: png64 } });
    sessions.setMaterials(file, "edgemodders.edgefab", { crate_body: null });
    assert.deepEqual(Object.keys(sessions.materials(file)), ["crate_lid"]);
    // A press goes only to the opener's listeners, and to one REDcode could not place.
    assert.equal(sessions.fire(file, { button: "stop" }), 1);
    const stop = sessions.listen(undefined, (e) => got.unknown.push(e));
    assert.equal(sessions.fire(file, { button: "stop" }), 2);
    stop();
    assert.equal(sessions.fire(file, { button: "nope" }), 0);
    assert.deepEqual([got.fab.length, got.mat.length, got.unknown.length], [2, 0, 1]);
    assert.deepEqual(got.fab[0], { file, button: "stop" });
    // A listener that throws does not stop the others.
    sessions.listen("edgemodders.edgefab", () => { throw new Error("boom"); });
    const errors = [];
    assert.equal(sessions.fire(file, { button: "stop" }, (e) => errors.push(e.message)), 2);
    assert.deepEqual(errors, ["boom"]);
    assert.deepEqual(told, ["section", "row", "head", "materials", "materials"]);
    // Opened again by the same tool: it keeps what it set. By another tool: it starts clean, and the view hears that.
    sessions.open(file, "edgemodders.edgefab");
    assert.equal(sessions.section(file).title, "Match");
    sessions.open(file, "edgemodders.edgemat");
    assert.equal(sessions.section(file), null);
    assert.deepEqual(sessions.materials(file), {});
    assert.deepEqual(told.slice(5), ["section", "materials"]);
    assert.equal(sessions.fire(file, { button: "stop" }), 0);
    // closeModel on the folder (or the tab closing) drops it; opened again it starts clean.
    sessions.setSection(file, "edgemodders.edgemat", { title: "Mat" });
    assert.equal(sessions.drop("C:\\Props"), 1);
    assert.equal(sessions.has(file), false);
    assert.throws(() => sessions.updateRow(file, "edgemodders.edgemat", row()), /not open/);
    sessions.open(file, "edgemodders.edgemat");
    assert.equal(sessions.section(file), null);
    assert.throws(() => sessions.updateRow(file, "edgemodders.edgemat", row()), /setModelSection first/);
  });

  await check("restored tabs: the page's kept state is checked; the opener alone hears of it and lists it", () => {
    const file = path.resolve("props/neon/view.glb");
    assert.deepEqual(ms.keptModel({ file, title: "Neon box", opener: "edgemodders.edgefab", view: {} }), { file, title: "Neon box", opener: "edgemodders.edgefab" });
    assert.deepEqual(ms.keptModel({ file }), { file, title: "view.glb", opener: undefined });
    for (const bad of [undefined, null, "x", {}, { file: 3 }, { file: "view.glb" }, { file: path.resolve("a.exe") }]) assert.equal(ms.keptModel(bad), undefined);
    const sessions = new ms.ModelSessions();
    sessions.open(file, "edgemodders.edgefab");
    const heard = [];
    sessions.listenRestored("edgemodders.edgemat", () => heard.push("mat"));
    const stop = sessions.listenRestored("edgemodders.edgefab", (e) => heard.push(e.file));
    assert.equal(sessions.fireRestored(file), 1);
    assert.deepEqual(heard, [file]);
    assert.deepEqual([sessions.files("edgemodders.edgefab"), sessions.files("edgemodders.edgemat"), sessions.files(undefined)], [[file], [], [file]]);
    sessions.setSection(file, "edgemodders.edgefab", { title: "T" });
    stop();
    assert.equal(sessions.fireRestored(file), 0);
    sessions.drop(file);
    assert.deepEqual(sessions.files("edgemodders.edgefab"), []);
    assert.equal(sessions.fireRestored(file), 0, "a closed tab is not restored");
    const pkg = JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8"));
    assert.ok(pkg.activationEvents.includes("onWebviewPanel:redcode.model"), "REDcode wakes for its tab");
  });

  await check("model section: an opener REDcode could not tell lets any caller through, as onPartAction does", () => {
    const pa = require("../dist/partActions.js");
    assert.equal(pa.heardBy(undefined, "a"), true);
    assert.equal(pa.heardBy("a", undefined), true);
    assert.equal(pa.heardBy("a", "a"), true);
    assert.equal(pa.heardBy("a", "b"), false);
    const sessions = new ms.ModelSessions();
    sessions.open("d:\\m.glb", undefined);
    sessions.setSection("d:\\m.glb", "any.tool", { title: "T" });
    // The first tool REDcode can tell that opens it then owns it, keeping what was set.
    sessions.open("d:\\m.glb", "edgemodders.edgefab");
    assert.equal(sessions.section("d:\\m.glb").title, "T");
    assert.throws(() => sessions.setSection("d:\\m.glb", "any.tool", null), /only that extension/);
  });

  await check("model section: the Opens Test's flat PNG is a real PNG of its colour", async () => {
    const zlib = await import("node:zlib");
    const { flatPng } = require("../../../tools/test-extensions/opens-test/crate.js");
    const png = flatPng("#b5651d");
    assert.equal(ms.imageMime(png), "image/png");
    // Every chunk's CRC is right, and the pixels inflate to the colour.
    let at = 8;
    const chunks = {};
    while (at < png.length) {
      const length = png.readUInt32BE(at);
      const type = png.subarray(at + 4, at + 8).toString("ascii");
      const data = png.subarray(at + 8, at + 8 + length);
      assert.equal(png.readUInt32BE(at + 8 + length), zlib.crc32(png.subarray(at + 4, at + 8 + length)), type);
      chunks[type] = data;
      at += 12 + length;
    }
    assert.deepEqual(Object.keys(chunks), ["IHDR", "IDAT", "IEND"]);
    const raw = zlib.inflateSync(chunks.IDAT);
    assert.deepEqual([...raw.subarray(1, 4)], [0xb5, 0x65, 0x1d]);
  });

  await check("model section: the 3D view's host and page are wired, and the page reads no file", () => {
    const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
    const host = read("src/meshViewer.ts");
    assert.match(host, /type: "modelEvent", press/);
    assert.match(host, /this\.sessions\?\.fire\(file, m\.press/);
    assert.match(host, /this\.sessions\?\.drop\(full\)/);
    assert.match(host, /data:\$\{mime\};base64,/);
    // A head alone goes to the page as one, and the page's lines reach REDcode's output.
    assert.match(host, /type: "modelHead", head: change\.head/);
    assert.match(host, /m\?\.type === "log" && typeof m\.line === "string"/);
    assert.match(host, /log: \(line\) => vscode\.postMessage\(\{ type: "log"/);
    assert.match(host, /this\.pictures\.forget\(full\)/);
    const page = read("webview/meshViewer.ts");
    assert.match(page, /\^data:image\\\/\(png\|jpeg\|gif\|webp\);base64,/);
    assert.doesNotMatch(page, /innerHTML/);
    const ext = read("src/extension.ts");
    for (const m of ["setModelMaterials", "setModelSection", "updateModelRow"]) assert.match(ext, new RegExp(`${m}: async \\(file, \\w+\\) => \\{\\n\\s+const caller = callingExtension\\(\\);`));
    assert.match(ext, /modelSessions\.open\(full, caller\)/);
  });
}

// ---- Simple motions on a model a tool opened (REDcode issue #68, for EDGEfab's Add Motion) ----

{
  const mm = require("../dist/modelMotions.js");
  const ms = require("../dist/modelSection.js");
  const at = (m, [x, y, z]) => [0, 1, 2].map((r) => m[r] * x + m[4 + r] * y + m[8 + r] * z + m[12 + r]);
  const near = (a, b, what) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-9, `${what ?? ""} ${a} is not ${b}`));

  await check("model motions: what a tool gives is checked whole, with the field that is wrong", () => {
    assert.equal(mm.checkModelMotions(null), null);
    assert.equal(mm.checkModelMotions({}), null, "nothing in it moves");
    assert.equal(mm.checkModelMotions({ whole: [], parts: { lid: [] } }), null);
    assert.deepEqual(mm.checkModelMotions({ whole: [{ kind: "spin", axis: [0, 2, 0], speed: 90, reverse: true, other: 1 }], parts: { lid: [{ kind: "bob", axis: [0, 1, 0], speed: 0.5, amount: 0.1, reverse: false }] } }), {
      whole: [{ kind: "spin", axis: [0, 2, 0], speed: 90, reverse: true }],
      parts: { lid: [{ kind: "bob", axis: [0, 1, 0], speed: 0.5, amount: 0.1 }] },
    });
    const one = (over) => () => mm.checkModelMotions({ parts: { lid: [{ kind: "swing", axis: [1, 0, 0], speed: 1, amount: 20, ...over }] } });
    one({})();
    assert.throws(one({ kind: "wobble" }), /lid\[0\]\.kind is one of spin, swing, bob, slide/);
    assert.throws(one({ axis: [0, 0, 0] }), /lid\[0\]\.axis has no direction/);
    assert.throws(one({ axis: [0, 1] }), /lid\[0\]\.axis is a list of three numbers/);
    assert.throws(one({ axis: [0, NaN, 1] }), /axis is a list of three numbers/);
    assert.throws(one({ speed: -1 }), /lid\[0\]\.speed is a number, 0 or more/);
    assert.throws(one({ speed: undefined }), /speed is a number/);
    assert.throws(one({ amount: undefined }), /lid\[0\]\.amount is a number \(degrees each way\)/);
    assert.throws(one({ kind: "slide", amount: "far" }), /amount is a number \(metres each way\)/);
    assert.throws(one({ pivot: [1, 2] }), /lid\[0\]\.pivot is a list of three numbers/);
    assert.throws(one({ reverse: 1 }), /reverse is true or false/);
    assert.throws(() => mm.checkModelMotions([]), /an object with whole and parts, or null/);
    assert.throws(() => mm.checkModelMotions(undefined), /or null/);
    assert.throws(() => mm.checkModelMotions({ whole: {} }), /whole is a list of motions/);
    assert.throws(() => mm.checkModelMotions({ parts: [] }), /parts is an object of material name/);
    assert.throws(() => mm.checkModelMotions({ whole: Array(9).fill({ kind: "spin", axis: [0, 1, 0], speed: 1 }) }), /at most 8 motions/);
  });

  await check("model motions: each kind moves a point as it says, about its pivot, and is at rest at 0", () => {
    const spin = { kind: "spin", axis: [0, 5, 0], speed: 90, pivot: [1, 0, 0] };
    for (const m of [spin, { kind: "swing", axis: [1, 1, 0], speed: 1, amount: 30 }, { kind: "bob", axis: [0, 1, 0], speed: 1, amount: 2 }]) near(at(mm.motionMatrix(m, 0), [3, 4, 5]), [3, 4, 5], m.kind);
    // A second at 90 degrees a second is a quarter turn: right-handed about Y, what lies along X goes to -Z.
    const quarter = mm.advance([spin], [0], 1);
    near(quarter, [0.25]);
    near(at(mm.motionMatrix(spin, quarter[0]), [2, 7, 0]), [1, 7, -1], "spin");
    near(at(mm.motionMatrix(spin, quarter[0]), [1, 3, 0]), [1, 3, 0], "the pivot stays");
    near(mm.advance([{ ...spin, reverse: true }], [0], 1), [-0.25]);
    // A quarter of its round is the farthest a sine goes, and half of it is back at rest.
    const bob = { kind: "bob", axis: [0, 3, 0], speed: 0.5, amount: 0.2 };
    near(at(mm.motionMatrix(bob, mm.advance([bob], [0], 0.5)[0]), [0, 1, 0]), [0, 1.2, 0], "bob");
    near(at(mm.motionMatrix(bob, mm.advance([bob], [0], 1.5)[0]), [0, 1, 0]), [0, 0.8, 0], "bob, the other way");
    const swing = { kind: "swing", axis: [0, 0, 1], speed: 1, amount: 90, pivot: [0, 1, 0] };
    near(at(mm.motionMatrix(swing, 0.25), [1, 1, 0]), [0, 2, 0], "swing");
    near(at(mm.motionMatrix(swing, 0.5), [1, 1, 0]), [1, 1, 0], "swing, back");
    // A long look stays within one round.
    assert.ok(Math.abs(mm.advance([spin], [0], 1e7)[0]) < 1);
  });

  await check("model motions: several on one piece go together, the first the outermost, and a new speed does not jump", () => {
    const bob = { kind: "bob", axis: [0, 1, 0], speed: 1, amount: 1 };
    const tip = { kind: "spin", axis: [0, 0, 1], speed: 360 };
    near(at(mm.pieceMatrix([bob, tip], [0.25, 0.25]), [1, 0, 0]), [0, 2, 0], "bob, then spin");
    near(at(mm.pieceMatrix([tip, bob], [0.25, 0.25]), [1, 0, 0]), [-1, 1, 0], "spin, then bob: the bob is turned too");
    assert.deepEqual(mm.carryPhases([bob, tip], [0.1, 0.2], [{ ...bob, speed: 3 }, { ...bob }, tip]), [0.1, 0, 0]);
    assert.deepEqual(mm.carryPhases(undefined, undefined, [bob]), [0]);
  });

  await check("model motions: only the opener sets them; a bad one changes nothing; another opener starts still", () => {
    const sessions = new ms.ModelSessions();
    const file = "C:\\Props\\fan\\view.glb";
    const told = [];
    sessions.open(file, "edgemodders.edgefab");
    sessions.watch(file, (c) => told.push(c));
    const spin = { whole: [{ kind: "spin", axis: [0, 1, 0], speed: 30 }] };
    sessions.setMotions(file, "edgemodders.edgefab", spin);
    assert.deepEqual(sessions.motions("c:/props/fan/view.glb"), spin);
    assert.throws(() => sessions.setMotions(file, "edgemodders.edgemat", null), /only that extension/);
    assert.throws(() => sessions.setMotions(file, "edgemodders.edgefab", { whole: [{ kind: "spin" }] }), /whole\[0\]\.axis/);
    assert.deepEqual(sessions.motions(file), spin);
    assert.deepEqual(told, [{ type: "motions", motions: spin }]);
    sessions.open(file, "edgemodders.edgemat");
    assert.equal(sessions.motions(file), null);
    assert.deepEqual(told.slice(1), [{ type: "motions", motions: null }]);
    assert.throws(() => sessions.setMotions("C:\\Props\\other.glb", "edgemodders.edgefab", spin), /setModelMotions: .*is not open/);
    const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
    assert.match(read("src/extension.ts"), /setModelMotions: async \(file, motions\) => \{\n\s+const caller = callingExtension\(\);/);
    assert.match(read("src/meshViewer.ts"), /if \(motions\) view\.setMotions\(motions\);/, "a view mounted again moves again");
  });
}

await check("cache: an export stands only for the file it was made from, an older one put in its place included (#59)", async () => {
  const src = write("cacheFrom/source/archive/base/a.mesh", "first");
  const root = path.join(tmp, "cacheFrom", "cache");
  let made = 0;
  const bridge = {
    exportFile: async (file, archiveDir, rawDir) => {
      made++;
      const out = path.join(rawDir, path.relative(archiveDir, file).replace(/\.mesh$/, ".glb"));
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.writeFileSync(out, `glb of ${fs.readFileSync(file, "utf8")}`);
      return { ok: true, written: [out] };
    },
  };
  const get = () => ec.cachedExport(bridge, root, { file: src }, ".glb", {}, "glTF");
  const first = await get();
  assert.equal(first.cached, false);
  assert.equal((await get()).cached, true);
  fs.writeFileSync(src, "backup!");
  const old = new Date(Date.now() - 86400000);
  fs.utimesSync(src, old, old);
  const again = await get();
  assert.equal(again.cached, false, "an older file is another file");
  assert.equal(fs.readFileSync(again.file, "utf8"), "glb of backup!");
  // An export an older REDcode made has no note: it goes by its time once, then by the note.
  fs.rmSync(`${again.file}.from`);
  assert.equal((await get()).cached, true);
  fs.writeFileSync(src, "older still");
  fs.utimesSync(src, old, old);
  assert.equal((await get()).cached, false);
  assert.equal(made, 3);
});
await check("a mesh's shape: the same when only its looks changed, another with other geometry (#59)", () => {
  const glb = (material, name, bin) => {
    let json = Buffer.from(JSON.stringify({ materials: [{ name: material }], meshes: [{ name, extras: { materialNames: [material] } }], nodes: [{ name, mesh: 0 }] }));
    json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 32)]);
    const head = Buffer.alloc(20);
    head.writeUInt32LE(0x46546c67, 0);
    head.writeUInt32LE(2, 4);
    head.writeUInt32LE(20 + json.length + 8 + bin.length, 8);
    head.writeUInt32LE(json.length, 12);
    head.write("JSON", 16);
    const chunk = Buffer.alloc(8);
    chunk.writeUInt32LE(bin.length, 0);
    chunk.write("BIN\0", 4);
    return Buffer.concat([head, json, chunk, bin]);
  };
  const a = ec.glbShape(glb("red", "submesh_00_LOD_1", Buffer.from([1, 2, 3, 4])));
  assert.equal(ec.glbShape(glb("a_new_look", "submesh_00_LOD_1", Buffer.from([1, 2, 3, 4]))), a);
  assert.notEqual(ec.glbShape(glb("red", "submesh_00_LOD_1", Buffer.from([1, 2, 3, 5]))), a);
  assert.notEqual(ec.glbShape(glb("red", "submesh_00_LOD_2", Buffer.from([1, 2, 3, 4]))), a);
  assert.ok(ec.glbShape(Buffer.from("not a glb")));
});
await check("an open file is shown in the pane that has it: every plain open goes through openTab (#61)", () => {
  const src = new URL("../src/", import.meta.url);
  for (const f of fs.readdirSync(src).filter((x) => x.endsWith(".ts") && x !== "openTab.ts")) {
    const text = fs.readFileSync(new URL(f, src), "utf8");
    // A call of its own names the pane it wants.
    for (const line of text.split("\n")) if (/executeCommand\("vscode\.openWith"/.test(line)) assert.match(line, /viewColumn/, `${f}: use openTab, or name the pane: ${line.trim()}`);
  }
});

await check("EDGEkit's side bar header: its proposed menu is put in when packaging, never in the source, where F5 shows an error for it", () => {
  const tool = fs.readFileSync(new URL("../../../tools/package-extension.mjs", import.meta.url), "utf8");
  for (const name of ["redcode", "edgeanim"]) {
    const pkg = JSON.parse(fs.readFileSync(new URL(`../../${name}/package.json`, import.meta.url), "utf8"));
    assert.ok(!("viewContainer/title" in pkg.contributes.menus), `${name}: take viewContainer/title out of package.json`);
    assert.ok(!pkg.enabledApiProposals, `${name}: the Marketplace refuses enabledApiProposals`);
    assert.match(tool, new RegExp(`${name}: "${name}\\.openWiki"`));
    assert.ok(pkg.contributes.commands.some((c) => c.command === `${name}.openWiki`));
    assert.equal(pkg.contributes.viewsContainers.activitybar[0].id, name);
  }
  const flow = fs.readFileSync(new URL("../../../.github/workflows/release.yml", import.meta.url), "utf8");
  assert.match(flow, /vsce publish --packagePath "\$\{VSIX\}"/, "the Marketplace gets the plain copy");
  assert.match(flow, /ovsx publish "\$\{OPENVSX:-\$\{VSIX\}\}"/, "Open VSX gets EDGEkit's");
});

await check("each editor opened by a command has a manual of its own on the wiki: its book does not open REDcode's front page", () => {
  const src = (f) => fs.readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8"), pages = src("wikiPages.ts");
  const tabs = fs.readdirSync(new URL("../src/", import.meta.url)).filter((f) => f.endsWith(".ts")).flatMap((f) => [...src(f).matchAll(/super\(host, \{ viewType: "(redcode\.\w+)"/g)].map((m) => m[1]));
  assert.ok(tabs.length >= 4);
  for (const t of tabs) assert.match(pages, new RegExp(`"${t.replace(".", "\\.")}": "[\\w-]+/index\\.html"`), `${t}: give it a page in ByViewType`);
});

await check("a click goes through a part that draws nothing at that spot, by the picture's own alpha test (#65)", () => {
  const THREE = require("three");
  const { drawnAt } = require("../dist/drawnAt.js");
  // Two by two pixels: the image's first row is white then black, the second black then black.
  const map = (px, set = {}) => Object.assign(new THREE.DataTexture(new Uint8Array(px.flatMap((g) => [g, g, g, 255])), 2, 2), set);
  const hit = (material, u, v, more = {}) => ({ object: { material }, uv: new THREE.Vector2(u, v), ...more });
  const cut = (alphaMap, set = {}) => Object.assign(new THREE.MeshStandardMaterial({ alphaMap, alphaTest: 0.5 }), set);
  const invisible = cut(map([0, 0, 0, 0]));
  for (const [u, v] of [[0.1, 0.1], [0.9, 0.9], [1.5, -0.2]]) assert.equal(drawnAt(hit(invisible, u, v)), false);
  const holes = cut(map([255, 0, 0, 0]));
  assert.equal(drawnAt(hit(holes, 0.2, 0.2)), true, "the image's first row is v = 0 where it is not turned over");
  assert.equal(drawnAt(hit(holes, 0.7, 0.2)), false);
  assert.equal(drawnAt(hit(holes, 0.2, 0.7)), false);
  assert.equal(drawnAt(hit(cut(map([255, 0, 0, 0], { flipY: true })), 0.2, 0.7)), true, "turned over");
  assert.equal(drawnAt(hit(cut(map([255, 0, 0, 0], { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping })), 3.2, -0.8)), true, "tiled");
  assert.equal(drawnAt(hit(cut(map([255, 0, 0, 0], { channel: 1 })), 0.7, 0.7, { uv1: new THREE.Vector2(0.2, 0.2) })), true, "the second UVs");
  // No alpha test: everything the ray hits is drawn, glass too. An image that cannot be read leaves the part clickable.
  assert.equal(drawnAt(hit(new THREE.MeshStandardMaterial(), 0.5, 0.5)), true);
  assert.equal(drawnAt(hit(new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.1 }), 0.5, 0.5)), true);
  assert.equal(drawnAt(hit(cut(new THREE.Texture({ width: 4, height: 4 })), 0.5, 0.5)), true);
  assert.equal(drawnAt({ ...hit([new THREE.MeshStandardMaterial(), invisible], 0.5, 0.5), face: { materialIndex: 1 } }), false);
  assert.match(fs.readFileSync(new URL("../webview/meshViewer.ts", import.meta.url), "utf8"), /intersectObjects\([^;]*\)\.find\(drawnAt\)/);
});

await check("packing several projects into one mod: the last wins, nothing is written into them, the result goes where it is asked (#67)", async () => {
  const { packProject, packWarnings, projectAt } = require("../dist/pack.js");
  const root = fs.mkdtempSync(path.join(tmp, "pack-"));
  const write = (...at) => {
    const text = at.pop();
    const file = path.join(root, ...at);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
  };
  const files = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => path.relative(dir, path.join(e.parentPath, e.name)).split(path.sep).join("/")).sort() : []);
  for (const n of ["one", "two", "master"]) write(n, `${n}.cpmodproj`, `<CP77Mod><Name>${n}</Name><ModName>${n}_mod</ModName><Version>2.0</Version></CP77Mod>`);
  write("one", "source", "archive", "base", "a.mesh", "one a");
  write("one", "source", "archive", "base", "b.mesh", "one b");
  write("two", "source", "archive", "Base", "B.mesh", "two b");
  write("two", "source", "archive", "base", "c.mesh", "two c");
  write("master", "source", "archive", "base", "c.mesh", "master c");
  write("one", "source", "resources", "one.xl", "one");
  write("two", "source", "resources", "deep", "one.xl", "two");
  write("two", "source", "resources", "r6", "tweaks", "t.yaml", "two t");
  write("one", "source", "resources", "info.json", JSON.stringify({ customSounds: [{ name: "s", type: "mod_sfx_2d", file: "s.wav" }, { name: "only", type: "mod_skip" }] }));
  write("one", "source", "customSounds", "s.wav", "one s");
  write("master", "source", "resources", "info.json", JSON.stringify({ customSounds: [{ name: "s", type: "mod_sfx_2d", file: "s.wav" }] }));
  write("master", "source", "customSounds", "s.wav", "master s");
  write("master", "packed", "old.txt", "stays");
  const before = files(root);
  const seen = [];
  const bridge = {
    pack: async (dir, outDir, name) => {
      seen.push({ dir, name, files: files(dir).map((f) => [f, fs.readFileSync(path.join(dir, f), "utf8")]) });
      fs.mkdirSync(outDir, { recursive: true });
      const archive = path.join(outDir, `${name}.archive`);
      fs.writeFileSync(archive, "archive");
      return { archive, bytes: 7, files: seen.at(-1).files.length, warnings: [] };
    },
  };
  const at = (n) => projectAt(path.join(root, n));
  assert.equal(projectAt(path.join(root, "one", "one.cpmodproj")).modName, "one_mod");
  assert.throws(() => projectAt(root), /not a WolvenKit project/);
  assert.throws(() => projectAt(path.join(root, "gone.cpmodproj")), /There is no project file/);

  const into = path.join(root, "result");
  // The project itself among the added ones, and one of them twice, each count once.
  const s = await packProject(bridge, at("master"), { clean: true, redmod: false, add: [at("two"), at("one"), at("master"), at("two")], into }, () => undefined);
  assert.equal(seen[0].name, "master_mod");
  assert.deepEqual(seen[0].files, [["base/a.mesh", "one a"], ["base/b.mesh", "two b"], ["base/c.mesh", "master c"]]);
  assert.ok(!fs.existsSync(seen[0].dir), "the gathered folder is gone");
  assert.deepEqual(files(into), ["archive/pc/mod/master_mod.archive", "archive/pc/mod/one.xl", "r6/tweaks/t.yaml"]);
  assert.equal(fs.readFileSync(path.join(into, "archive", "pc", "mod", "one.xl"), "utf8"), "two");
  assert.deepEqual(s.shared.map((x) => [x.path.split(path.sep).join("/").toLowerCase(), x.projects]).sort(), [["base/b.mesh", ["one_mod", "two_mod"]], ["base/c.mesh", ["two_mod", "master_mod"]], ["deep/one.xl", ["one_mod", "two_mod"]]]);
  assert.equal(s.packedDir, into);
  assert.deepEqual(files(root).filter((f) => !f.startsWith("result/")), before, "no project was written to, its packed folder included");
  assert.ok(packWarnings(s).some((w) => /only a REDmod carries/.test(w)));
  await assert.rejects(packProject(bridge, at("master"), { clean: true, redmod: false, into }, () => undefined), /not empty/);
  await assert.rejects(packProject(bridge, at("master"), { clean: true, redmod: false, into: path.join(root, "one", "source", "raw"), add: [at("one")] }, () => undefined), /inside the source files of one_mod/);

  const mod = await packProject(bridge, at("master"), { clean: false, redmod: true, add: [at("one")], into: path.join(root, "redmod") }, () => undefined);
  const info = JSON.parse(fs.readFileSync(path.join(root, "redmod", "mods", "master_mod", "info.json"), "utf8"));
  assert.deepEqual(info.customSounds.map((c) => c.name), ["only", "s"]);
  assert.equal(info.version, "2.0");
  assert.equal(fs.readFileSync(path.join(root, "redmod", "mods", "master_mod", "customSounds", "s.wav"), "utf8"), "master s");
  assert.deepEqual(mod.sharedSounds, ["s"]);
  assert.ok(packWarnings(mod).some((w) => /more than one project has the custom sound s/.test(w)));

  // Alone and as before: packed from its own folder into its own packed folder, which clean empties first.
  const own = await packProject(bridge, at("master"), { clean: true, redmod: false }, () => undefined);
  assert.equal(seen.at(-1).dir, path.join(root, "master", "source", "archive"));
  assert.deepEqual(files(path.join(root, "master", "packed")), ["archive/pc/mod/master_mod.archive"]);
  assert.deepEqual([own.shared, own.sharedSounds], [[], []]);
});

{
  const st = require("../dist/sectorTools.js");
  const near = (a, b, eps = 1e-6) => assert.ok(["x", "y", "z"].every((k) => Math.abs(a[k] - b[k]) < eps), `${JSON.stringify(a)} against ${JSON.stringify(b)}`);

  await check("sector view tools (#35): yaw, pitch and the axes agree with the game's, both ways", () => {
    near(wv.lookAlong(0), { x: 0, y: 1, z: 0 });
    near(wv.lookAlong(90), { x: -1, y: 0, z: 0 });
    near(wv.lookAlong(0, 90), { x: 0, y: 0, z: 1 });
    for (const [yaw, pitch] of [[0, 0], [35, -20], [-120, 60], [179, 5]]) {
      const a = wv.anglesOf(wv.lookAlong(yaw, pitch));
      assert.ok(closeTo(a.yaw, yaw) && closeTo(a.pitch, pitch), JSON.stringify(a));
    }
    assert.deepEqual(wv.toView({ x: 1, y: 2, z: 3 }), wv.toGltf([1, 2, 3]));
    assert.deepEqual(wv.gamePoint(wv.toView({ x: 1, y: 2, z: 3 })), { x: 1, y: 2, z: 3 });
  });

  await check("sector view tools (#35): a box turns with its yaw, a frustum opens as its field of view says, an area is filled", () => {
    const span = (lines, i) => {
      const v = lines.filter((_, n) => n % 3 === i);
      return Math.max(...v) - Math.min(...v);
    };
    // In the view's axes: X the game's X, Y its Z, Z its Y turned round.
    const box = (yaw) => wv.shapeOf({ kind: "box", id: "b", position: { x: 10, y: 20, z: 5 }, size: { x: 4, y: 2, z: 1 }, yaw }).lines;
    assert.deepEqual([0, 1, 2].map((i) => Math.round(span(box(0), i) * 1000) / 1000), [4, 1, 2]);
    assert.deepEqual([0, 1, 2].map((i) => Math.round(span(box(90), i) * 1000) / 1000), [2, 1, 4]);
    // Looking along +Y with 90 degrees top to bottom: at 3 m it is 6 m high (and a roof over that) and 12 m wide at 2 to 1.
    const f = wv.shapeOf({ kind: "frustum", id: "f", position: { x: 0, y: 0, z: 0 }, yaw: 0, fov: 90, aspect: 2, length: 3 }).lines;
    assert.ok(closeTo(span(f, 0), 12) && closeTo(Math.min(...f.filter((_, n) => n % 3 === 1)), -3) && closeTo(Math.min(...f.filter((_, n) => n % 3 === 2)), -3));
    // An L of 3 squares: its triangles cover 3, wound either way round.
    const l = [[0, 0], [2, 0], [2, 1], [1, 1], [1, 2], [0, 2]].map(([x, y]) => ({ x, y, z: 0 }));
    for (const o of [l, [...l].reverse()]) {
      const area = wv.triangles(o).reduce((s, [a, b, c]) => s + Math.abs((o[b].x - o[a].x) * (o[c].y - o[a].y) - (o[c].x - o[a].x) * (o[b].y - o[a].y)) / 2, 0);
      assert.ok(closeTo(area, 3), String(area));
    }
  });

  await check("sector view tools (#35): items are checked, and their ids stay apart from the sector's things", () => {
    const point = { kind: "point", id: "a", position: { x: 1, y: 2, z: 3 } };
    assert.deepEqual(wv.checkItems([{ ...point, colour: "#FFAA00", other: 1 }]), [{ ...point, colour: "#ffaa00" }]);
    assert.throws(() => wv.checkItems([point, point]), /two items have the id a/);
    assert.throws(() => wv.checkItem({ ...point, position: { x: 1, y: NaN, z: 3 } }), /item\.position is \{ x, y, z \} in/);
    assert.throws(() => wv.checkItem({ kind: "light", id: "a" }), /item\.kind is/);
    assert.throws(() => wv.checkItem({ kind: "volume", id: "v", outline: [point.position], height: 1 }), /outline is 3 to/);
    const id = wv.overlayItemId("a.b/x#1", "base\\s.streamingsector#12");
    assert.deepEqual(wv.overlayItemOf(id), { overlay: "a.b/x#1", item: "base\\s.streamingsector#12" });
    assert.equal(wv.overlayItemOf("base\\s.streamingsector#12"), null);
  });

  await check("sector view tools (#35): a NodeRef is found whole, or from a # on, never by part of a name", () => {
    const full = "$/03_night_city/#c_city_center/plaza/#rest_area_01/bench_002";
    for (const w of [full, "#rest_area_01/bench_002", "#REST_AREA_01/Bench_002"]) assert.ok(st.sameNodeRef(full, w), w);
    for (const w of ["", "#area_01/bench_002", "bench_002", "#rest_area_01"]) assert.ok(!st.sameNodeRef(full, w), w);
    assert.ok(!st.sameNodeRef(null, "#a"));
  });

  const page = (tools, sector = "base\\a.streamingsector", nodes = {}) => {
    const posts = [];
    const p = tools.openView({ sector, uri: `redcode-game:/${sector}`, post: (m) => posts.push(m), findNode: async (r) => nodes[r] });
    return { posts, page: p, take: () => posts.splice(0) };
  };
  const pin = (id, over = {}) => ({ kind: "point", id, position: { x: 0, y: 0, z: 0 }, ...over });

  await check("sector view tools (#35): a tool draws in every view, its overlays outlive a page built anew, and one tool never touches another's", () => {
    const tools = new st.SectorTools(async () => "");
    const a = tools.register("maker.a", { name: "Tool A" });
    const opened = [];
    a.onDidOpenView((v) => {
      opened.push(v.sector);
      v.setOverlay("places", { title: "Places", items: [pin("one")] });
    });
    const one = page(tools);
    assert.deepEqual(opened, ["base\\a.streamingsector"]);
    assert.deepEqual(one.take(), [{ type: "sectorOverlay", id: "maker.a/places", tool: "maker.a", name: "Tool A", overlay: { title: "Places", visible: true, items: [pin("one")] } }]);
    const b = tools.register("maker.b", { name: "Tool B" });
    assert.equal(b.views.length, 1, "a tool that comes later finds the view open");
    b.views[0].setOverlay("places", { title: "B's", items: [], visible: false });
    assert.throws(() => b.views[0].changeOverlay("shots", { visible: true }), /no overlay shots/);
    a.views[0].changeOverlay("places", { unsaved: true, set: [pin("two"), pin("one", { label: "First" })], remove: [] });
    assert.deepEqual(one.page.overlays().map((o) => [o.id, o.overlay.items.map((x) => x.label ?? x.id), o.overlay.unsaved]), [["maker.a/places", ["First", "two"], true], ["maker.b/places", [], undefined]]);
    one.take();
    a.dispose();
    assert.deepEqual(one.take(), [{ type: "sectorOverlayGone", id: "maker.a/places" }]);
    assert.equal(b.views[0].open, true);
    assert.throws(() => tools.register("maker.b", { name: "Again" }), /registered in the sector view already/);
    tools.register("maker.a", { name: "Back" });
    assert.equal(one.page.overlays().length, 1);
  });

  await check("sector view tools (#35): a refused change leaves the overlay as it was", () => {
    const tools = new st.SectorTools(async () => "");
    const a = tools.register("maker.a", { name: "A" });
    const one = page(tools);
    a.views[0].setOverlay("p", { title: "P", items: [pin("one")] });
    one.take();
    assert.throws(() => a.views[0].changeOverlay("p", { title: "New", remove: ["one"], set: [pin("x", { colour: "red" })] }), /colour is a colour/);
    assert.throws(() => a.views[0].setOverlay("p", { items: [] }), /needs a title/);
    assert.deepEqual([one.posts.length, one.page.overlays()[0].overlay], [0, { title: "P", visible: true, items: [pin("one")] }]);
  });

  await check("sector view tools (#35): picks reach every tool, the checkbox only its own, and a throwing listener stops no one", () => {
    const lines = [];
    const tools = new st.SectorTools(async () => "", (l) => lines.push(l));
    const [a, b] = [tools.register("maker.a", { name: "A" }), tools.register("maker.b", { name: "B" })];
    const [ha, hb] = [[], []];
    a.onDidPick(() => {
      throw new Error("broken");
    });
    a.onDidPick((e) => ha.push(e.thing));
    b.onDidPick((e) => hb.push(e.thing));
    a.onDidToggleOverlay((e) => ha.push([e.overlay, e.visible]));
    b.onDidToggleOverlay((e) => hb.push([e.overlay, e.visible]));
    const one = page(tools);
    a.views[0].setOverlay("p/q", { title: "P", items: [pin("one")] });
    const node = { kind: "node", sector: "base\\a.streamingsector", entry: 7, copy: 0, mesh: "m.mesh" };
    one.page.receive({ type: "sectorPicked", thing: { ...node, extra: 1 } });
    one.page.receive({ type: "sectorPicked", thing: { kind: "item", overlay: "maker.a/p/q", item: "one" } });
    one.page.receive({ type: "sectorPicked", thing: null });
    one.page.receive({ type: "sectorPicked", thing: { kind: "node", entry: "7" } });
    one.page.receive({ type: "sectorOverlayShown", overlay: "maker.a/p/q", on: false });
    const heard = [node, { kind: "item", tool: "maker.a", overlay: "p/q", item: "one" }, null];
    assert.deepEqual(hb, heard);
    assert.deepEqual(ha, [...heard, ["p/q", false]]);
    assert.equal(lines.filter((l) => /broken/.test(l)).length, 3);
    // Hidden by the modder: the tool drawing it anew does not bring it back unless it asks to.
    a.views[0].setOverlay("p/q", { title: "P", items: [] });
    assert.equal(one.page.overlays()[0].overlay.visible, false);
  });

  await check("sector view tools (#35): the camera and show are asked of the page, and a closed view answers nothing more", async () => {
    let one;
    const tools = new st.SectorTools(async (p) => {
      setTimeout(() => (one = page(tools, p, { "#door": { entry: 5 } })), 5);
      return `redcode-game:/${p.toUpperCase()}`;
    });
    const a = tools.register("maker.a", { name: "A" });
    const closed = [];
    a.onDidCloseView((v) => closed.push(v.sector));
    const v = await a.open("b.streamingsector");
    assert.equal(v.sector, "b.streamingsector");
    v.setOverlay("p", { title: "P", items: [pin("one")] });
    one.take();
    const answer = (value, error) => one.page.receive({ type: "sectorAnswer", ask: one.posts.at(-1).ask, value, error });
    const cam = v.camera();
    answer({ yaw: 3 });
    assert.deepEqual(await cam, { yaw: 3 });
    const go = v.show({ overlay: "p", item: "one", select: true });
    await new Promise((r) => setTimeout(r));
    assert.deepEqual(one.posts.at(-1).show, { overlay: "maker.a/p", item: "one", select: true });
    answer(true);
    assert.equal(await go, true);
    assert.equal(await v.show({ overlay: "p", item: "gone" }), false);
    assert.equal(await v.show({ nodeRef: "#window" }), false);
    const door = v.show({ nodeRef: "#door" });
    await new Promise((r) => setTimeout(r, 5));
    assert.deepEqual(one.posts.at(-1).show, { entry: 5 });
    answer(null, "no");
    await assert.rejects(door, /^Error: no$/);
    await assert.rejects(v.show({}), /show takes/);
    await assert.rejects(v.show({ camera: { position: { x: 0, y: 0, z: 0 } } }), /camera\.yaw/);
    const late = v.camera();
    one.page.close();
    await assert.rejects(late, /tab was closed/);
    assert.deepEqual([closed, v.open, a.views.length], [["b.streamingsector"], false, 0]);
    assert.throws(() => v.setOverlay("p", { title: "P", items: [] }), /is closed/);
  });

  // P2: a tool's meshes, looks for the sector's own things, the selection, and a view opened at a place.
  await check("sector view tools (#35 P2): a mesh stands where the sector's things would, turned and sized the same way", () => {
    const put = (more) => wv.meshMatrix({ kind: "mesh", id: "m", mesh: "a.mesh", position: { x: 10, y: -20, z: 3 }, ...more });
    const same = (a, b) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-9, `${i}: ${a} against ${b}`));
    const half = (deg) => [0, 0, Math.sin((deg * Math.PI) / 360), Math.cos((deg * Math.PI) / 360)];
    same(put({}), wv.transformToGltf([10, -20, 3], [0, 0, 0, 1]));
    same(put({ yaw: 37, scale: 2 }), wv.transformToGltf([10, -20, 3], half(37), [2, 2, 2]));
    same(put({ rotation: { i: 0.2, j: -0.5, k: 0.1, r: 0.9 }, scale: { x: 1, y: 2, z: 3 } }), wv.transformToGltf([10, -20, 3], [0.2, -0.5, 0.1, 0.9], [1, 2, 3]));
  });

  await check("sector view tools (#35 P2): a mesh's path, size and turn are checked, and so are the looks", () => {
    const mesh = { kind: "mesh", id: "m", mesh: "base/props/chair.mesh", position: { x: 0, y: 0, z: 0 } };
    assert.deepEqual(wv.checkItem({ ...mesh, appearance: "" }), { ...mesh, mesh: "base\\props\\chair.mesh" });
    for (const file of ["E:\\props\\chair.glb", "E:/props/chair.mesh"]) assert.equal(wv.checkItem({ ...mesh, mesh: file }).mesh, file);
    for (const bad of ["base\\chair.ent", "base\\chair.glb", "E:\\chair.fbx", ""]) assert.throws(() => wv.checkItem({ ...mesh, mesh: bad }), /item\.mesh is/, bad);
    for (const scale of [0, NaN, { x: 1, y: 0, z: 1 }, { x: 1 }]) assert.throws(() => wv.checkItem({ ...mesh, scale }), /item\.scale is/);
    assert.throws(() => wv.checkItem({ ...mesh, rotation: { i: 0, j: 0, k: 0, r: 0 } }), /item\.rotation is/);
    const here = "base\\s.streamingsector";
    assert.deepEqual(wv.checkNodes([{ entry: 4, look: "ghost", other: 1 }, { sector: "base/t.streamingsector", entry: 0, copy: 2, look: "highlight", colour: "#FFF000", mesh: "a/b.mesh" }], "nodes", here), [
      { sector: here, entry: 4, look: "ghost" },
      { sector: "base\\t.streamingsector", entry: 0, copy: 2, look: "highlight", colour: "#fff000", mesh: "a\\b.mesh" },
    ]);
    for (const [bad, says] of [[{ entry: -1, look: "hide" }, /nodes\[0\]\.entry/], [{ entry: 1, look: "gone" }, /nodes\[0\]\.look/], [{ entry: 1, copy: 1.5, look: "hide" }, /nodes\[0\]\.copy/], [{ sector: "a.mesh", entry: 1, look: "hide" }, /nodes\[0\]\.sector/]]) assert.throws(() => wv.checkNodes([bad], "nodes", here), says);
    assert.throws(() => wv.checkNodes([{ entry: 1, look: "hide" }]), /sector/);
  });

  await check("sector view tools (#35 P2): looks go to the page with the view's own sector, and a list given anew takes the old one's place", () => {
    const a = new st.SectorTools(async () => "");
    const t = a.register("maker.a", { name: "A" });
    const one = page(a);
    const v = t.views[0];
    v.setOverlay("p", { title: "P", items: [], nodes: [{ entry: 3, look: "hide" }] });
    const at = { sector: "base\\a.streamingsector" };
    assert.deepEqual(one.take()[0].overlay.nodes, [{ ...at, entry: 3, look: "hide" }]);
    assert.throws(() => v.changeOverlay("p", { title: "New", nodes: [{ entry: 3, look: "no" }] }), /changeOverlay\.nodes\[0\]\.look/);
    assert.equal(one.page.overlays()[0].overlay.title, "P");
    v.changeOverlay("p", { nodes: [{ entry: 5, look: "ghost" }] });
    assert.deepEqual(one.take()[0].change, { nodes: [{ ...at, entry: 5, look: "ghost" }] });
    // Kept for a page built anew, and left alone by a change that names none.
    v.changeOverlay("p", { set: [pin("one")] });
    assert.deepEqual(one.page.overlays()[0].overlay.nodes, [{ ...at, entry: 5, look: "ghost" }]);
    v.changeOverlay("p", { nodes: [] });
    assert.deepEqual(one.page.overlays()[0].overlay.nodes, []);
  });

  await check("sector view tools (#35 P2): the selection is told, read and set, by the tools' own names", async () => {
    const tools = new st.SectorTools(async () => "");
    const [a, b] = [tools.register("maker.a", { name: "A" }), tools.register("maker.b", { name: "B" })];
    const one = page(tools);
    const heard = [];
    for (const t of [a, b]) t.onDidChangeSelection((e) => heard.push(e.count));
    one.page.receive({ type: "sectorSelected", count: 3 });
    assert.deepEqual(heard, [3, 3]);
    const answer = (value) => one.page.receive({ type: "sectorAnswer", ask: one.posts.at(-1).ask, value });
    const v = a.views[0];
    const node = { kind: "node", sector: "base\\a.streamingsector", entry: 7 };
    const got = v.selection();
    assert.equal(one.posts.at(-1).selection, true);
    answer([node, { kind: "item", overlay: "maker.b/x/y", item: "i" }, "broken", null]);
    assert.deepEqual(await got, [node, { kind: "item", tool: "maker.b", overlay: "x/y", item: "i" }]);
    const set = v.select([{ overlay: "p", item: "one" }, { entry: 7 }, { sector: "base/b.streamingsector", entry: 1, copy: 2 }], { add: true });
    await new Promise((r) => setTimeout(r));
    assert.deepEqual(one.posts.at(-1).select, { things: [{ overlay: "maker.a/p", item: "one" }, { sector: "base\\a.streamingsector", entry: 7 }, { sector: "base\\b.streamingsector", entry: 1, copy: 2 }], add: true });
    answer(2);
    assert.equal(await set, 2);
    await assert.rejects(v.select([{ entry: "7" }]), /select\[0\] is/);
    await assert.rejects(v.select({}), /select takes a list/);
  });

  await check("sector view tools (#35 P2): the sectors in a box are asked with its corners in order", async () => {
    const tools = new st.SectorTools(async () => "");
    const v = (tools.register("maker.a", { name: "A" }), page(tools));
    const t = tools.register("maker.c", { name: "C" });
    const asked = t.views[0].showSectors({ min: { x: 5, y: 0, z: 9 }, max: { x: 1, y: 2, z: 3 } }, { ghost: true });
    await new Promise((r) => setTimeout(r));
    assert.deepEqual(v.posts.at(-1).sectors, { box: { min: [1, 0, 3], max: [5, 2, 9] }, ghost: true });
    v.page.receive({ type: "sectorAnswer", ask: v.posts.at(-1).ask, value: [{ sector: "b", things: 4 }] });
    assert.deepEqual(await asked, [{ sector: "b", things: 4 }]);
    await assert.rejects(t.views[0].showSectors({ min: { x: 0, y: 0, z: 0 } }), /showSectors: max/);
  });

  await check("sector view tools (#35 P2): a view opened at a place finds its sector and goes there, unless something is to be selected", async () => {
    const opened = [];
    let one;
    const tools = new st.SectorTools(
      async (p, o) => {
        opened.push([p, o?.select]);
        one ??= page(tools, p);
        return `redcode-game:/${p}`;
      },
      () => undefined,
      async (at) => (at.x > 100 ? undefined : "base\\near.streamingsector"),
    );
    const t = tools.register("maker.a", { name: "A" });
    const place = { x: 1, y: 2, z: 3 };
    const go = t.open({ position: place });
    await new Promise((r) => setTimeout(r, 5));
    assert.deepEqual(one.posts.at(-1).show, { position: place });
    one.page.receive({ type: "sectorAnswer", ask: one.posts.at(-1).ask, value: true });
    assert.equal((await go).sector, "base\\near.streamingsector");
    const posts = one.posts.length;
    await t.open({ position: place }, { select: 4 });
    assert.equal(one.posts.length, posts, "openSector's select goes to the thing itself");
    assert.deepEqual(opened, [["base\\near.streamingsector", undefined], ["base\\near.streamingsector", 4]]);
    await assert.rejects(t.open({ position: { x: 500, y: 0, z: 0 } }), /no sector has anything at 500, 0, 0/);
    await assert.rejects(t.open({}), /open: position/);
  });

  // P3: the handles, and a place clicked.
  const quat = (deg, axis = "k") => ({ i: 0, j: 0, k: 0, [axis]: Math.sin((deg * Math.PI) / 360), r: Math.cos((deg * Math.PI) / 360) });
  const level = (deg) => quat(deg);
  const drag = (mode, item, more) => {
    const from = wv.poseOf(item);
    return { mode, from, to: { ...from, ...more }, scale: { x: 1, y: 1, z: 1 }, ...(more.scale ? { scale: more.scale } : {}) };
  };

  await check("sector view tools (#35 P3): a drag writes only what it changes, and a yaw stays a yaw", () => {
    const box = { kind: "box", id: "b", label: "B", position: { x: 1, y: 2, z: 3 }, size: { x: 1, y: 2, z: 4 }, yaw: 30, handles: ["move"] };
    assert.deepEqual(wv.dragged(box, drag("move", box, { position: { x: 1.5, y: 2, z: 3.00001 } })), { ...box, position: { x: 1.5, y: 2, z: 3 } });
    const turned = wv.dragged(box, drag("turn", box, { turn: level(200) }));
    assert.deepEqual(turned, { ...box, yaw: -160 });
    assert.deepEqual(wv.dragged(box, drag("scale", box, { scale: { x: 2, y: 1, z: 0.5 } })), { ...box, size: { x: 2, y: 2, z: 2 } });
    const pin = { kind: "point", id: "p", position: { x: 0, y: 0, z: 0 } };
    assert.equal(wv.dragged(pin, drag("turn", pin, { turn: level(90) })).yaw, 90);
    const mesh = { kind: "mesh", id: "m", mesh: "a.mesh", position: { x: 0, y: 0, z: 0 } };
    assert.equal(wv.dragged(mesh, drag("scale", mesh, { scale: { x: 1.5, y: 1.5, z: 1.5 } })).scale, 1.5);
    assert.deepEqual(wv.dragged({ ...mesh, scale: 2 }, drag("scale", mesh, { scale: { x: 1, y: 1, z: 3 } })).scale, { x: 2, y: 2, z: 6 });
    // Made smaller again and again, it stays there to be made larger.
    const tiny = drag("scale", mesh, { scale: { x: 0.01, y: 0.01, z: 0.01 } });
    assert.equal(wv.dragged({ ...mesh, scale: 0.05 }, tiny).scale, 0.001);
    assert.deepEqual(wv.dragged({ ...mesh, scale: { x: -0.05, y: 1, z: 1 } }, tiny).scale, { x: -0.001, y: 0.01, z: 0.01 });
    // One with a rotation keeps one, tilted as the handles were; one without stays level whatever they did.
    const tilted = wv.dragged({ ...mesh, rotation: quat(0) }, drag("turn", mesh, { turn: quat(90, "i") }));
    assert.ok(closeTo(tilted.rotation.i, Math.SQRT1_2) && closeTo(tilted.rotation.r, Math.SQRT1_2) && !("yaw" in tilted));
    assert.equal(wv.dragged(mesh, drag("turn", mesh, { turn: quat(40, "i") })).yaw, 0);
  });

  await check("sector view tools (#35 P3): a shot turns by yaw, pitch and its own roll, as it is drawn", () => {
    const shot = { kind: "frustum", id: "s", position: { x: 1, y: 1, z: 1 }, yaw: 50, pitch: -6, roll: 20, fov: 40 };
    const back = wv.dragged(shot, drag("turn", shot, {}));
    assert.deepEqual([back.yaw, back.pitch, back.roll], [50, -6, 20]);
    // Turned 90 degrees about the way up: its yaw alone. What is drawn of it turns with it.
    const q = wv.poseOf({ ...shot, yaw: 140 }).turn;
    const next = wv.dragged(shot, drag("turn", shot, { turn: q }));
    assert.deepEqual([next.yaw, next.pitch, next.roll], [140, -6, 20]);
    const drawn = wv.shapeOf(shot).lines;
    const far = wv.gamePoint(drawn.slice(0, 3));
    const again = wv.gamePoint(wv.shapeOf(next).lines.slice(0, 3));
    near(again, { x: 1 - (far.y - 1), y: 1 + (far.x - 1), z: far.z }, 1e-4);
    const { roll, ...plain } = shot;
    assert.ok(roll && !("roll" in wv.dragged(plain, drag("turn", plain, { turn: q }))), "one without a roll is given none");
  });

  await check("sector view tools (#35 P3): several go as one: each turns about the handles, an area with its floor level, and each scales where it stands", () => {
    const grip = { kind: "point", id: "g", position: { x: 0, y: 0, z: 0 } };
    const other = { kind: "box", id: "o", position: { x: 2, y: 0, z: 1 }, size: { x: 1, y: 1, z: 1 } };
    const area = { kind: "volume", id: "v", outline: [[1, 0], [3, 0], [3, 2], [1, 2]].map(([x, y]) => ({ x, y, z: 5 })), height: 2 };
    const quarter = drag("turn", grip, { turn: level(90) });
    assert.deepEqual(wv.dragged(other, quarter), { ...other, position: { x: 0, y: 2, z: 1 }, yaw: 90 });
    assert.deepEqual(wv.dragged(area, quarter).outline, [[0, 1], [0, 3], [-2, 3], [-2, 1]].map(([x, y]) => ({ x, y, z: 5 })));
    const twice = drag("scale", grip, { scale: { x: 2, y: 2, z: 2 } });
    assert.deepEqual(wv.dragged(area, twice), { ...area, outline: [[0, -1], [4, -1], [4, 3], [0, 3]].map(([x, y]) => ({ x, y, z: 5 })), height: 4 });
    assert.deepEqual(wv.dragged(other, twice).position, other.position);
    // The view's axes and back.
    const t = { i: 0.1, j: -0.2, k: 0.3, r: 0.9 };
    assert.deepEqual(wv.gameTurn(wv.turnToView(t)), t);
  });

  await check("sector view tools (#35 P3): an item's handles are checked: a pin and a shot have none to scale with", () => {
    const at = { position: { x: 0, y: 0, z: 0 } };
    assert.deepEqual(wv.checkItem({ kind: "mesh", id: "m", mesh: "a.mesh", ...at, handles: ["scale", "move"] }).handles, ["move", "scale"]);
    assert.ok(!("handles" in wv.checkItem({ kind: "point", id: "p", ...at, handles: [] })));
    for (const bad of ["move", ["lift"], ["scale"]]) assert.throws(() => wv.checkItem({ kind: "point", id: "p", ...at, handles: bad }), /item\.handles is a list of "move", "turn"$/);
  });

  await check("sector view tools (#35 P3): a drag reaches the tool whose item it is, and its end is kept", () => {
    const lines = [];
    const tools = new st.SectorTools(async () => "", (l) => lines.push(l));
    const [a, b] = [tools.register("maker.a", { name: "A" }), tools.register("maker.b", { name: "B" })];
    const one = page(tools);
    const [ha, hb] = [[], []];
    a.onDidMoveItems((e) => ha.push([e.phase, e.mode, e.items]));
    b.onDidMoveItems((e) => hb.push(e.items.map((x) => x.item.id)));
    a.views[0].setOverlay("p", { title: "P", items: [pin("one", { handles: ["move"] }), pin("two")] });
    b.views[0].setOverlay("q", { title: "Q", items: [pin("three", { handles: ["move"] })] });
    const to = (x) => pin("one", { handles: ["move"], position: { x, y: 0, z: 0 } });
    const say = (phase, items) => one.page.receive({ type: "sectorMoved", phase, mode: "move", items });
    say("start", [{ overlay: "maker.a/p", item: to(0) }]);
    say("step", [{ overlay: "maker.a/p", item: to(1) }]);
    assert.equal(one.page.overlays()[0].overlay.items[0].position.x, 0, "a step is not kept");
    say("end", [{ overlay: "maker.a/p", item: to(2) }, { overlay: "maker.b/q", item: pin("three") }, { overlay: "maker.a/p", item: pin("gone") }, { overlay: "maker.a/p", item: { kind: "point" } }]);
    assert.deepEqual(ha, [["start", "move", [{ overlay: "p", item: to(0) }]], ["step", "move", [{ overlay: "p", item: to(1) }]], ["end", "move", [{ overlay: "p", item: to(2) }]]]);
    assert.deepEqual(hb, [["three"]]);
    assert.equal(one.page.overlays()[0].overlay.items[0].position.x, 2);
    assert.equal(lines.length, 1);
    one.page.receive({ type: "sectorMoved", phase: "jump", mode: "move", items: [] });
    assert.equal(ha.length, 3);
  });

  await check("sector view tools (#35 P3): a place clicked comes back, and one waited for ends with Esc, the token, a page built anew and the registration", async () => {
    const tools = new st.SectorTools(async () => "");
    const t = tools.register("maker.a", { name: "A" });
    const one = page(tools);
    const v = t.views[0];
    const soon = () => new Promise((r) => setTimeout(r));
    const answer = (value) => one.page.receive({ type: "sectorAnswer", ask: one.posts.at(-1).ask, value });
    const up = { x: 0, y: 0, z: 1 };
    const spot = { position: { x: 1, y: 2, z: 3 }, normal: up };
    let got = v.pickPlace({ hint: " Click a chair " });
    await soon();
    assert.deepEqual(one.posts.at(-1).place, { hint: "Click a chair", name: "A" });
    answer({ ...spot, thing: { kind: "node", sector: "s.streamingsector", entry: 4 } });
    assert.deepEqual(await got, { ...spot, thing: { kind: "node", sector: "s.streamingsector", entry: 4 } });
    got = v.pickPlace();
    await soon();
    answer(null);
    assert.equal(await got, null);
    let cancel;
    const token = { isCancellationRequested: false, onCancellationRequested: (l) => ((cancel = l), { dispose() {} }) };
    got = v.pickPlace({}, token);
    await soon();
    cancel();
    assert.equal(await got, null);
    assert.equal(one.posts.at(-1).type, "sectorAskEnd");
    assert.equal(await v.pickPlace({}, { ...token, isCancellationRequested: true }), null);
    got = v.pickPlace();
    const camera = v.camera();
    await soon();
    one.page.overlays();
    assert.equal(await got, null);
    answer({ yaw: 1 });
    assert.deepEqual(await camera, { yaw: 1 }, "only the place is given up");
    got = v.pickPlace();
    await soon();
    t.dispose();
    assert.equal(await got, null);
    await assert.rejects(v.pickPlace(), /disposed/);
    const again = tools.register("maker.a", { name: "A" }).views[0];
    await assert.rejects(again.pickPlace({ hint: "" }), /pickPlace: hint/);
  });

  await check("sector view tools (#35 P4): a mesh's look names a game mesh, a copy on disk at its game path, and the same copies once", () => {
    const mesh = "base\\a\\chair.mesh";
    const file = "C:/Mods/desk/base/a/Chair.mesh";
    assert.deepEqual(wv.checkMeshLooks([{ mesh: "base/a/chair.mesh", appearance: "", other: 1 }, { mesh, appearance: "red", file, wears: "blue" }]), [{ mesh }, { mesh, appearance: "red", file, wears: "blue" }]);
    for (const [bad, why] of [
      [{}, /meshes is a list/],
      [[{ mesh: "C:\\a\\chair.mesh" }], /game path/],
      [[{ mesh, file: "C:\\other\\chair.mesh" }], /ending in its game path/],
      [[{ mesh, file: mesh }], /ending in its game path/],
      [[{ mesh }, { mesh: mesh.toUpperCase() }], /there twice/],
      [Array.from({ length: 65 }, (_, i) => ({ mesh: `base\\${i}.mesh` })), /at most 64/],
    ]) assert.throws(() => wv.checkMeshLooks(bad), why, JSON.stringify(bad).slice(0, 80));
    const tools = new st.SectorTools(async () => "");
    const v = tools.register("maker.a", { name: "A" });
    const one = page(tools);
    v.views[0].setOverlay("p", { title: "P", items: [], meshes: [{ mesh }] });
    v.views[0].changeOverlay("p", { title: "Q" });
    assert.deepEqual(one.page.overlays()[0].overlay.meshes, [{ mesh }], "a change that names no meshes leaves them");
    v.views[0].changeOverlay("p", { meshes: [] });
    assert.deepEqual(one.posts.at(-1).change, { meshes: [] });
    assert.deepEqual(one.page.overlays()[0].overlay.meshes, []);
  });

  await check("sector view tools (#35 P4): a tool's buttons are in every view, and a press says what it was for", () => {
    const tools = new st.SectorTools(async () => "");
    const t = tools.register("maker.a", { name: "A" });
    const one = page(tools);
    const ran = [];
    t.onDidRunAction((e) => ran.push([e.view.sector, e.action, e.thing, e.things]));
    t.setActions([{ id: "save", label: " Save ", where: "bar", title: "Keep it" }, { id: "own", label: "Own", where: "picked", overlay: "p" }, { id: "mesh", label: "Mesh", where: "picked", for: "meshes" }]);
    const list = [{ id: "save", label: "Save", where: "bar", title: "Keep it" }, { id: "own", label: "Own", where: "picked", for: "items", overlay: "p" }, { id: "mesh", label: "Mesh", where: "picked", for: "meshes" }];
    const message = { type: "sectorToolActions", tool: "maker.a", name: "A", actions: list };
    assert.deepEqual(one.take(), [message]);
    const two = page(tools, "base\\b.streamingsector");
    assert.deepEqual(two.take(), [message], "a view opened later has them");
    assert.deepEqual(two.page.panels(), [message], "and a page built anew");
    const act = (m) => two.page.receive({ type: "sectorToolAct", tool: "maker.a", ...m });
    const node = (entry) => ({ kind: "node", sector: "base\\b.streamingsector", entry, mesh: "m.mesh" });
    act({ action: "save", thing: node(1), things: [node(1)] });
    act({ action: "mesh", thing: { ...node(1), part: 2, material: "wood" }, things: [node(1), node(2), { kind: "node" }] });
    act({ action: "mesh", thing: node(3) });
    act({ action: "mesh", thing: null });
    act({ action: "gone", thing: node(1) });
    act({ tool: "maker.b", action: "save" });
    const b = "base\\b.streamingsector";
    assert.deepEqual(ran, [[b, "save", null, []], [b, "mesh", { ...node(1), part: 2, material: "wood" }, [node(1), node(2)]], [b, "mesh", node(3), [node(3)]]]);
    const ok = { id: "a", label: "A", where: "picked" };
    for (const [bad, why] of [
      [ok, /takes a list/],
      [[ok, ok], /two actions have the id a/],
      [[{ ...ok, where: "menu" }], /where is "bar" or "picked"/],
      [[{ ...ok, for: "walls" }], /for is "items"/],
      [[{ ...ok, for: "things", overlay: "p" }], /overlay goes with for/],
      [[{ ...ok, where: "bar", for: "items" }], /for an action on the picked thing/],
      [Array.from({ length: 25 }, (_, i) => ({ ...ok, id: `a${i}` })), /at most 24/],
    ]) assert.throws(() => t.setActions(bad), why);
    assert.deepEqual(two.page.panels(), [message], "a refused list changes nothing");
    one.take();
    t.dispose();
    assert.deepEqual(one.take(), [{ ...message, actions: [] }]);
    assert.deepEqual(two.page.panels(), []);
    assert.throws(() => t.setActions([]), /disposed/);
  });

  await check("sector view tools (#35 P4): a tool's section is a tree of rows, and only what it has now can be pressed", () => {
    const tools = new st.SectorTools(async () => "");
    const t = tools.register("maker.a", { name: "A" });
    const one = page(tools);
    const v = t.views[0];
    const used = [];
    t.onDidUseSection((e) => used.push([e.row, e.button]));
    const rows = [
      { id: "chairs", label: "Chairs", open: true, thing: { mesh: "base/chair.mesh", appearance: "red" } },
      { id: "one", label: "One", parent: "chairs", detail: "2 m", swatches: ["#FF0000"], busy: true, buttons: [{ id: "go", label: "Go" }], thing: { overlay: "p", item: "one" } },
      { id: "two", label: "Two", parent: "one", thing: { entry: 7, copy: 1 } },
    ];
    v.setSection({ title: "Scene", text: "3 things", progress: 0.5, buttons: [{ id: "all", label: "All" }], rows }, { show: true });
    const section = {
      title: "Scene",
      text: "3 things",
      progress: 0.5,
      buttons: [{ id: "all", label: "All" }],
      rows: [
        { id: "chairs", label: "Chairs", open: true, thing: { mesh: "base\\chair.mesh", appearance: "red" } },
        { id: "one", label: "One", detail: "2 m", parent: "chairs", swatches: ["#ff0000"], busy: true, buttons: [{ id: "go", label: "Go" }], thing: { overlay: "maker.a/p", item: "one" } },
        { id: "two", label: "Two", parent: "one", thing: { sector: "base\\a.streamingsector", entry: 7, copy: 1 } },
      ],
    };
    const message = { type: "sectorToolSection", tool: "maker.a", name: "A", section };
    assert.deepEqual(one.take(), [{ ...message, show: true }]);
    assert.deepEqual(one.page.panels(), [message], "a page built anew is not brought forward again");
    const use = (row, button) => one.page.receive({ type: "sectorToolUse", tool: "maker.a", ...(row ? { row } : {}), ...(button ? { button } : {}) });
    use("one", "go");
    use("two");
    use(undefined, "all");
    for (const stale of [["two", "go"], ["gone"], [undefined, "go"], ["one", "all"], []]) use(...stale);
    assert.deepEqual(used, [["one", "go"], ["two", undefined], [undefined, "all"]]);
    const row = { id: "a", label: "A" };
    for (const [bad, why] of [
      [[], /setSection takes/],
      [{ rows: {} }, /rows is a list/],
      [{ rows: [row, row] }, /two rows have the id a/],
      [{ rows: [{ ...row, parent: "b" }] }, /no row b for a/],
      [{ rows: [{ ...row, parent: "a" }] }, /stands under itself/],
      [{ rows: [{ ...row, parent: "b" }, { ...row, id: "b", parent: "a" }] }, /stands under itself/],
      [{ rows: [{ ...row, open: 1 }] }, /open is true or false/],
      [{ rows: [{ ...row, thing: { entry: -1 } }] }, /rows\[0\]\.thing is/],
      [{ progress: 2 }, /progress/],
      [{ rows: Array.from({ length: 10001 }, (_, i) => ({ id: `${i}`, label: "x" })) }, /at most 10000/],
    ]) assert.throws(() => v.setSection(bad), why);
    assert.deepEqual([one.take(), one.page.panels()], [[], [message]], "a refused section changes nothing");
    v.setSection(null);
    v.setSection(null);
    assert.deepEqual(one.take(), [{ type: "sectorToolSection", tool: "maker.a", name: "A", section: null }]);
    use("one", "go");
    assert.equal(used.length, 3);
    v.setSection({ text: "Again" });
    one.take();
    t.dispose();
    assert.deepEqual(one.take(), [{ type: "sectorToolSection", tool: "maker.a", name: "A", section: null }]);
  });

  await check("sector view tools (#35 P4): a pick says which part and material, and every copy of a mesh can be selected", async () => {
    const node = { kind: "node", sector: "s.streamingsector", entry: 1, mesh: "m.mesh" };
    assert.deepEqual(st.pickedThing({ ...node, part: 0, material: "wood" }), { ...node, part: 0, material: "wood" });
    assert.deepEqual(st.pickedThing({ ...node, part: 0 }), { ...node, part: 0 });
    assert.deepEqual(st.pickedThing({ ...node, material: "wood" }), node, "a material is a part's");
    const tools = new st.SectorTools(async () => "");
    const t = tools.register("maker.a", { name: "A" });
    const one = page(tools);
    const got = t.views[0].select([{ mesh: "base/a.mesh" }, { mesh: "base\\a.mesh", appearance: "red" }]);
    await new Promise((r) => setTimeout(r));
    const ask = one.posts.at(-1);
    assert.deepEqual(ask.select.things, [{ mesh: "base\\a.mesh" }, { mesh: "base\\a.mesh", appearance: "red" }]);
    one.page.receive({ type: "sectorAnswer", ask: ask.ask, value: 12 });
    assert.equal(await got, 12);
    await assert.rejects(t.views[0].select([{ name: "a" }]), /or \{ mesh, appearance \}/);
  });

  await check("sector view tools (#35): an action can be for marked things, for copies, and not for some classes", () => {
    const t = new st.SectorTools(async () => "").register("maker.a", { name: "A" });
    const on = { id: "a", label: "A", where: "picked", for: "things" };
    t.setActions([{ ...on, marked: false, copies: true, not: { worldCollisionNode: "No." } }]);
    for (const [bad, why] of [
      [{ ...on, marked: "yes" }, /marked is true or false/],
      [{ ...on, for: "items", copies: true }, /copies goes with for/],
      [{ ...on, for: "items", not: {} }, /not goes with for/],
      [{ ...on, not: ["worldCollisionNode"] }, /names at most/],
      [{ ...on, not: { worldCollisionNode: 1 } }, /not\.worldCollisionNode/],
    ]) assert.throws(() => t.setActions([bad]), why, JSON.stringify(bad));
  });

  const sa = require("../dist/sectorAsk.js");
  const sectorA = "base\\a.streamingsector", sectorB = "base\\b.streamingsector";

  const sr = require("../dist/sectorRemove.js");
  await check("remove in the sector view (#35): a removal is drawn only where the entry still is what was removed", () => {
    const entry = { index: 5, kind: "worldMeshNode", resource: "base\\bin.mesh", transform: { position: [1, 2, 3] } };
    const r = { sector: sectorA, entry: 5, kind: "worldMeshNode", resource: "Base\\Bin.mesh", position: [1, 2, 3.05] };
    assert.ok(sr.isStill(r, entry));
    assert.ok(!sr.isStill(r, undefined), "no such entry any more");
    assert.ok(!sr.isStill(r, { ...entry, kind: "worldStaticDecalNode" }), "another class");
    assert.ok(!sr.isStill(r, { ...entry, resource: "base\\lamp.mesh" }), "another mesh");
    assert.ok(!sr.isStill(r, { ...entry, transform: { position: [9, 2, 3] } }), "the same mesh somewhere else");
    // An instanced entry's own place is the sector's: one of its copies has to stand there, and the copy has to be there.
    const copies = { ...entry, transform: { position: [0, 0, 0] }, instances: [{ position: [7, 7, 7] }, { position: [1, 2, 3] }] };
    assert.ok(sr.isStill({ ...r, instances: [1] }, copies));
    assert.ok(!sr.isStill({ ...r, instances: [2] }, copies), "fewer copies now");
  });

  await check("remove in the sector view (#35): Remove, Restore and Bake, through EDGEbuilder's command, into a scene of the project's", async () => {
    const dir = path.join(tmp, "remove");
    const project = path.join(dir, "Project");
    fs.mkdirSync(project, { recursive: true });
    const cli = path.join(dir, "cli.mjs");
    // A stand-in for EDGEbuilder's cli.mjs: the same arguments and answers, over the same scene file.
    fs.writeFileSync(cli, `
      import fs from "node:fs"; import path from "node:path";
      const a = process.argv.slice(2), opt = (n) => { const i = a.indexOf("--" + n); return i < 0 ? undefined : a[i + 1]; };
      fs.appendFileSync(${JSON.stringify(path.join(dir, "calls.txt"))}, JSON.stringify(a) + "\\n");
      const say = (r, code = 0) => { console.log(JSON.stringify({ edgebuilder: "0.14.9", done: [], refused: [], errors: [], warnings: [], ...r })); process.exit(code); };
      if (fs.existsSync(${JSON.stringify(path.join(dir, "old"))})) say({ ok: false, errors: [{ code: "usage", text: "removals is not a command" }] }, 2);
      if (a[0] === "bake") {
        const raw = path.join(opt("project"), "source", "raw", "edgebuilder"); fs.mkdirSync(raw, { recursive: true });
        fs.writeFileSync(path.join(raw, "removals.bake.json"), JSON.stringify({ file: a[1], date: new Date(Date.now() + 1000).toISOString() }));
        say({ ok: true, removals: JSON.parse(fs.readFileSync(a[1], "utf8")).worldEdits.length, nodes: 0, written: [] });
      }
      const file = opt("scene"), sector = opt("sector"), entry = Number(opt("entry")), copy = opt("copy") === undefined ? undefined : Number(opt("copy"));
      const s = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : { format: 3, name: "Removals", objects: [], worldEdits: [] };
      if (a[1] === "list" && s.worldEdits.length) say({ ok: true, removals: [], perCopy: true, kinds: [{ kind: "worldMeshNode", remove: true, far: "stays" }, { kind: "worldCookedCollisionNode", remove: false, why: "Collision goes with its object.", far: "gone" }] });
      // 0.14.3 takes a scene with nothing to bake for a fault, in list and add as in a bake.
      if (fs.existsSync(file) && !s.worldEdits.length) say({ ok: false, errors: [{ code: "nothing-to-bake", text: "The scene has nothing a bake can write." }] }, 1);
      const save = () => fs.writeFileSync(file, JSON.stringify(s));
      const had = s.worldEdits.find((e) => e.node.sector === sector && e.node.entry === entry);
      if (a[1] === "add") {
        if (opt("bridge") === "broken.exe") say({ ok: false, errors: [{ code: "redbridge", text: "REDbridge failed: REDbridge exited (1)" }] }, 1);
        if (entry === 9) say({ ok: false, refused: [{ sector, entry, code: "kind-refused", why: "Not this one." }] }, 1);
        if (had) had.instances.push(copy);
        else s.worldEdits.push({ id: "e" + entry, action: "remove", label: "thing " + entry, node: { sector, entry, type: "worldMeshNode" }, fingerprint: { position: [entry, 0, 0] }, ...(copy === undefined ? {} : { instances: [copy], copies: 3 }), ...(entry === 1 ? { parts: [{ node: { sector, entry: 2, type: "worldMeshNode" } }, { node: { sector, entry: 3, type: "worldCookedCollisionNode" }, actors: [4] }] } : {}) });
        save(); say({ ok: true, done: [{ did: "added", id: "e" + entry, sector, entry, ...(entry === 1 ? { parts: 2 } : {}) }] });
      }
      if (had) { if (copy !== undefined && had.instances?.length > 1) had.instances = had.instances.filter((i) => i !== copy); else s.worldEdits.splice(s.worldEdits.indexOf(had), 1); save(); }
      say({ ok: true, done: had ? [{ did: "dropped", id: had.id, sector, entry }] : [] });
    `);
    const calls = () => fs.readFileSync(path.join(dir, "calls.txt"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
    const mesh = (index, more) => ({ index, kind: "worldMeshNode", resource: "base\\a.mesh", transform: { position: [index, 0, 0] }, ...more });
    const entries = [mesh(1), mesh(2), { index: 3, kind: "worldCookedCollisionNode", transform: { position: [0, 0, 0] } }, mesh(4, { transform: { position: [0, 0, 0] }, instances: [4, 40, 41].map((x) => ({ position: [x, 0, 0] })) }), mesh(5, { instances: [{ position: [5, 0, 0] }] }), mesh(9)];
    const told = [], said = [], trashed = [], chosen = {};
    let hidden = false, open = false, answer, bridge = {}, reads = 0;
    const tools = new st.SectorTools(async () => "", () => undefined);
    const posts = [];
    const view = tools.openView({ sector: sectorA, uri: "redcode-game:/a", post: (m) => posts.push(m), findNode: async () => undefined });
    const tool = tools.register("removals", { name: "Removals" });
    const d = sr.offerRemove(tool, {
      cli: () => ({ file: cli, node: process.execPath }),
      bridge: () => bridge,
      projectDir: () => project,
      entries: async () => (reads++, entries),
      chosen: (p) => chosen[p],
      choose: (p, f) => (chosen[p] = f),
      hidden: () => hidden,
      setHidden: (on) => (hidden = on),
      pickScene: async () => answer,
      openInGame: async () => open,
      busy: (_title, run) => run(() => undefined, new AbortController().signal),
      // A message with buttons is never answered unless a step says so: the next press must not wait for it.
      tell: (_level, text, ...buttons) => (told.push(text), buttons.includes(answer) ? Promise.resolve(answer) : new Promise(() => undefined)),
      say: (t) => said.push(t),
      trash: async (f) => void trashed.push(...f),
      openFile: () => undefined,
      packAndInstall: () => undefined,
      changed: () => undefined,
      log: () => undefined,
    });
    const until = async (what, test) => {
      for (let i = 0; i < 400; i++) {
        const v = test();
        if (v) return v;
        await new Promise((r) => setTimeout(r, 25));
      }
      throw new Error(`never: ${what}; told ${JSON.stringify(told)}`);
    };
    const last = (type) => posts.filter((m) => m.type === type).at(-1);
    const nodes = () => (last("sectorOverlay")?.overlay.nodes ?? []).map((n) => `${n.entry}${n.copy === undefined ? "" : `.${n.copy}`} ${n.look}`);
    const press = (action, ...things) => {
      const all = things.map(([entry, copy]) => ({ kind: "node", sector: sectorA, entry, ...(copy === undefined ? {} : { copy }) }));
      view.receive({ type: "sectorToolAct", tool: "removals", action, thing: all[0], things: all });
    };
    const use = (button, row) => view.receive({ type: "sectorToolUse", tool: "removals", button, row });
    const scene = path.join(project, "source", "scenes", "removals.scene.json");
    try {
      const buttons = await until("the buttons", () => last("sectorToolActions")?.actions.length && last("sectorToolActions").actions);
      assert.deepEqual(buttons.map((b) => b.label), ["Remove", "Remove All Copies", "Restore", "Restore All Copies"]);
      assert.equal(buttons[0].not.worldCookedCollisionNode, "Collision goes with its object.");
      assert.match(buttons[0].not.worldBuildingProxyMeshNode, /^A stand-in mesh/);
      assert.ok(!last("sectorToolSection"), "nothing is listed before anything is removed");

      // A bin with what lies in it: the scene is made, both are ghosted, its collision pieces are not.
      press("remove", [1]);
      await until("the bin ghosted", () => nodes().length === 2);
      assert.deepEqual(nodes(), ["1 ghost", "2 ghost"]);
      assert.ok(fs.existsSync(scene));
      const section = await until("the section", () => last("sectorToolSection")?.section);
      assert.equal(section.title, "Scene: Removals");
      assert.match(section.text, /Nothing changes in the game until/);
      assert.deepEqual(section.rows.map((r) => [r.label, r.detail]), [["thing 1", "with 1 more · still seen from far away"]]);
      // One copy of three; one of one is the entry itself.
      press("remove", [4, 1], [5, 0]);
      await until("a copy ghosted", () => nodes().includes("5 ghost"));
      assert.deepEqual(nodes(), ["1 ghost", "2 ghost", "4.1 ghost", "5 ghost"]);
      const added = calls().filter((a) => a[1] === "add");
      assert.ok(added[1].join(" ").includes("--entry 4 --copy 1") && !added[2].includes("--copy"), JSON.stringify(added));
      assert.equal(reads, 1, "the sector is read once");

      // Hidden in place of ghosted, and back.
      use("hide");
      await until("hidden", () => nodes()[0] === "1 hide");
      use("hide");
      await until("ghosted again", () => nodes()[0] === "1 ghost");

      // What the rules refuse is said without a command.
      const quiet = calls().length;
      view.receive({ type: "sectorToolAct", tool: "removals", action: "remove", thing: { kind: "node", sector: sectorA, entry: 7, class: "worldEffectNode" }, things: [{ kind: "node", sector: sectorA, entry: 7, class: "worldEffectNode" }, { kind: "node", sector: sectorA, entry: 3, class: "worldCookedCollisionNode" }] });
      await until("both kinds", () => told.includes("2 things of 2 stayed: EDGEbuilder does not take out a worldEffectNode. Collision goes with its object."));
      assert.equal(calls().length, quiet);
      // Of a selection, what the button could not take is named too, with why.
      view.receive({ type: "sectorToolAct", tool: "removals", action: "remove", thing: { kind: "node", sector: sectorA, entry: 9 }, things: [{ kind: "node", sector: sectorA, entry: 9 }], left: [{ kind: "node", sector: sectorA, entry: 7, class: "worldBuildingProxyMeshNode" }] });
      await until("the stand-in that stayed", () => told.some((t) => /^2 things of 2 stayed: A stand-in mesh .* Not this one\.$/.test(t)));

      // Refused by EDGEbuilder itself, and a REDbridge that does not start: EDGEbuilder's own is tried.
      press("remove", [9]);
      await until("the refusal", () => told.includes("Not this one."));
      bridge = { exe: "broken.exe", game: "G" };
      const before = calls().length;
      press("remove", [9]);
      await until("both tries", () => told.filter((t) => t === "Not this one.").length === 2);
      assert.deepEqual(calls().slice(before).map((a) => a.includes("--bridge")), [true, false]);

      // What was taken along comes back with its removal; a copy alone; the list's own Restore.
      press("restore", [2]);
      await until("the bin back", () => !nodes().includes("1 ghost"));
      use("restore", "r|e5");
      await until("5 back", () => nodes().join() === "4.1 ghost");

      // Baked, and changed since.
      use("bake");
      await until("the bake", () => told.some((t) => t.startsWith("Baked 1 removal into the project.")));
      await until("the section says so", () => /^Baked\./.test(last("sectorToolSection").section.text));
      fs.utimesSync(scene, new Date(Date.now() + 60_000), new Date(Date.now() + 60_000));
      d.refresh();
      await until("changed since", () => /^Changed since/.test(last("sectorToolSection").section.text));

      // After a game update the number names something else: not ghosted, and said.
      entries[3].instances[1].position = entries[3].instances[0].position = entries[3].instances[2].position = [500, 0, 0];
      d.refresh();
      const lost = await until("lost", () => /no longer fits the sector/.test(last("sectorToolSection").section.text) && last("sectorToolSection").section);
      assert.match(lost.rows[0].detail, /^find it again in EDGEbuilder/);
      assert.equal(lost.rows[0].thing, undefined);
      assert.equal(last("sectorOverlayGone")?.id, "removals/removed");

      // Nothing left, with a bake in the project: it can be taken out.
      use("restore", "r|e4");
      await until("nothing left", () => last("sectorToolSection").section?.buttons[0].id === "unbake");
      use("unbake");
      await until("the record in the bin", () => trashed.length === 1);
      assert.match(trashed[0], /removals\.bake\.json$/);

      // The emptied scene takes the next one, and keeps what else is in it.
      fs.writeFileSync(scene, JSON.stringify({ ...JSON.parse(fs.readFileSync(scene, "utf8")), name: "Mine", meta: { kept: 1 } }));
      press("remove", [5, 0]);
      await until("5 again", () => nodes().join() === "5 ghost");
      const kept = JSON.parse(fs.readFileSync(scene, "utf8"));
      assert.deepEqual([kept.name, kept.meta, kept.worldEdits.length], ["Mine", { kept: 1 }, 1]);

      // The project's own copy of the sector, and a scene open in the game: asked and refused, and nothing is written.
      const own = path.join(project, "source", "archive", "base", "a.streamingsector");
      fs.mkdirSync(path.dirname(own), { recursive: true });
      fs.writeFileSync(own, "");
      const then = calls().length;
      press("remove", [1]);
      await until("the warning", () => told.some((t) => /has its own copy of a, and nothing is taken out/.test(t)));
      answer = "Remove Anyway";
      press("remove", [1]);
      // Twice: the REDbridge given is still the one that does not start.
      await until("removed anyway", () => calls().length === then + 2);
      answer = undefined;
      open = true;
      press("remove", [1]);
      await until("open in the game", () => told.some((t) => /is open in EDGEbuilder in the game/.test(t)));
      assert.equal(calls().length, then + 2);

      // A file that is no scene is not taken.
      open = false;
      answer = path.join(dir, "no.scene.json");
      fs.writeFileSync(answer, "{");
      use("scene");
      await until("no scene", () => told.some((t) => /is not a scene REDcode can read/.test(t)));
      assert.deepEqual(chosen, {});
    } finally {
      d.dispose();
      view.close();
    }

    // An EDGEbuilder without the command: one button, which says what to do.
    fs.writeFileSync(path.join(dir, "old"), "");
    const rules = await sr.readRules({ file: cli, node: process.execPath });
    assert.match(rules.old, /Update EDGEbuilder to 0\.14\.2 or later .*: the game has 0\.14\.9\./);
  });

  await check("sector view tools (#35 P5): an assistant's overlay is read as the other tools write places, and a wrong one is refused before a window hears of it", () => {
    const at = { x: 1, y: 2, z: 3 };
    assert.deepEqual(sa.readOverlayAsk({ title: " Lamps ", sector: "base/a.streamingsector", colour: "#FFAA00", items: [{ kind: "point", position: [1, 2, 3] }, { kind: "box", id: "b", position: at, size: [1, 1, 1], rotation: [0, 0, 0, 1] }] }), {
      sector: sectorA,
      id: "Lamps",
      overlay: { title: "Lamps", items: [{ kind: "point", id: "1", position: at }, { kind: "box", id: "b", position: at, size: { x: 1, y: 1, z: 1 }, rotation: { i: 0, j: 0, k: 0, r: 1 } }], colour: "#ffaa00", visible: true },
      show: true,
    });
    // Where no sector is named, the overlay says where it is: its first place, or its first thing's sector.
    const outline = [[5, 5, 0], [6, 5, 0], [6, 6, 0]];
    assert.deepEqual(sa.readOverlayAsk({ title: "A", show: false, items: [{ kind: "volume", outline, height: 2 }] }).position, { x: 5, y: 5, z: 0 });
    assert.equal(sa.readOverlayAsk({ title: "A", nodes: [{ sector: "base/b.streamingsector", entry: 1, look: "ghost" }] }).sector, sectorB);
    const file = "C:\\mod\\source\\archive\\base\\a.streamingsector", entry = { entry: 1, look: "hide" };
    assert.deepEqual(sa.readOverlayAsk({ title: "A", sector: file, nodes: [entry] }).overlay.nodes, [entry], "its own sector is the view's");
    for (const [bad, why] of [
      [{ items: [] }, /title is a string/],
      [{ title: "A" }, /overlay is empty/],
      [{ title: "A", items: [{ kind: "point" }] }, /items\[0\]\.position is missing: give \{ x, y, z \}/],
      [{ title: "A", items: {} }, /items is a list/],
      [{ title: "A", sector: "base\\a.mesh", nodes: [entry] }, /is a \.streamingsector/],
      [{ title: "A", sector: sectorA, position: [0, 0, 0], nodes: [entry] }, /not both/],
      [{ title: "A", position: [0, 0, 0], nodes: [entry] }, /give sector, or a sector on each/],
      [{ title: "A", sector: sectorA, nodes: [{ entry: -1, look: "hide" }] }, /nodes\[0\]\.entry/],
      [{ title: "A", meshes: [{ mesh: "base\\a.mesh" }] }, /nothing in this overlay says where/],
    ]) assert.throws(() => sa.readOverlayAsk(bad), why, JSON.stringify(bad));
  });

  await check("sector view tools (#35 P5): an open sector is known by its game path or its file", () => {
    const own = { sector: sectorA, uri: "file:///c%3A/My%20Mod/source/archive/base/a.streamingsector" };
    assert.ok(sa.isView(own, "BASE/a.streamingsector"));
    assert.ok(sa.isView(own, "C:\\My Mod\\source\\archive\\base\\a.streamingsector"));
    assert.ok(!sa.isView(own, "C:\\Other\\source\\archive\\base\\a.streamingsector"));
    assert.ok(!sa.isView({ sector: sectorA, uri: "redcode-game:/base/a.streamingsector" }, "C:\\My Mod\\source\\archive\\base\\a.streamingsector"));
  });

  await check("sector view tools (#35 P5): the window with the sector open draws an assistant's overlay, once, and every window takes its own away", async () => {
    const was = process.env.LOCALAPPDATA;
    process.env.LOCALAPPDATA = path.join(tmp, "sector-ask");
    const state = path.join(tmp, "sector-ask", "REDcode");
    /** A window: its views, and a page that answers as the real one does. */
    const window = (name, focused) => {
      const posts = [], opened = [];
      const add = (sector) => {
        const uri = `redcode-game:/${sector}`;
        const p = tools.openView({ sector, uri, findNode: async () => undefined, post: (m) => {
          posts.push(m);
          if (m.type === "sectorAsk") setTimeout(() => p.receive({ type: "sectorAnswer", ask: m.ask, value: m.problems ? [`Not drawn in ${name}`] : true }));
        } });
        return uri;
      };
      const tools = new st.SectorTools(async (target) => {
        opened.push(target);
        if (/missing/.test(target)) throw new Error(`There is no ${target}`);
        return /^redcode-game:/.test(target) ? target : add(target);
      }, () => undefined, async (p) => (p.x === 9 ? undefined : sectorB));
      const tool = tools.register("redcode", { name: "Assistant" });
      const other = tools.register("maker.a", { name: "A" });
      const d = sa.answerOverlays(tool, { focused: () => focused, workspace: () => name, log: () => undefined });
      return { name, tools, tool, other, posts, opened, add, d, drawn: () => posts.filter((m) => m.type === "sectorOverlay" && m.tool === "redcode").map((m) => m.id) };
    };
    const front = window("Front", true), back = window("Back", false);
    back.add(sectorA);
    back.other.views[0].setOverlay("theirs", { title: "Theirs", items: [] });
    const ask = (v) => sa.askOverlay(sa.readOverlayAsk({ title: "Here", items: [{ kind: "point", position: [0, 0, 0] }], ...v }));
    try {
      const a = await ask({ sector: sectorA });
      assert.deepEqual(a, { sector: sectorA, uri: `redcode-game:/${sectorA}`, overlay: "Here", items: 1, shown: true, problems: ["Not drawn in Back"], overlays: ["Here"], window: "Back" });
      assert.deepEqual([front.opened, front.drawn(), back.opened, back.drawn()], [[], [], [a.uri], ["redcode/Here"]], "its tab came forward there, and the window in front did nothing");
      // Without show the tab stays where it is.
      assert.deepEqual([(await ask({ sector: sectorA, id: "two", show: false })).shown, back.opened.length], [false, 1]);
      // Open nowhere: the window in front opens it. By a place: the sector with the most there.
      assert.deepEqual([(await ask({})).sector, front.opened], [sectorB, [sectorB]]);
      await assert.rejects(ask({ sector: "base\\missing.streamingsector" }), /There is no base/);
      await assert.rejects(ask({ position: [9, 0, 0] }), /no sector has anything at 9, 0, 0/);

      // The modder's own button takes away what stands in that view.
      const section = back.posts.filter((m) => m.type === "sectorToolSection").at(-1).section;
      assert.deepEqual(section.buttons.map((b) => b.label), ["Take Away"]);
      assert.deepEqual(await sa.askClear({ id: "two" }, 600), [{ sector: sectorA, overlay: "two" }]);
      assert.deepEqual(back.tools.pages.keys().next().value.overlays().map((o) => o.id), ["maker.a/theirs", "redcode/Here"]);
      assert.deepEqual((await sa.askClear({}, 600)).map((c) => c.sector).sort(), [sectorA, sectorB]);
      assert.deepEqual(back.tools.pages.keys().next().value.overlays().map((o) => o.id), ["maker.a/theirs"], "another tool's stays");
      assert.equal(back.posts.filter((m) => m.type === "sectorToolSection").at(-1).section, null);
      assert.deepEqual(await sa.askClear({}, 400), []);
      await ask({ sector: sectorA });
      const page = back.tools.pages.keys().next().value;
      page.receive({ type: "sectorToolUse", tool: "redcode", button: "clear" });
      assert.deepEqual(page.overlays().map((o) => o.id), ["maker.a/theirs"]);
      assert.deepEqual([fs.readdirSync(path.join(state, "sector-view")), fs.readdirSync(state)], [[], ["sector-view"]], "nothing of a request is left behind");
    } finally {
      front.d.dispose();
      back.d.dispose();
    }
    try {
      await assert.rejects(sa.askOverlay(sa.readOverlayAsk({ title: "A", items: [{ kind: "point", position: [0, 0, 0] }] }), { claimMs: 300 }), /No REDcode window answered/);
      assert.deepEqual(fs.readdirSync(state), ["sector-view"]);
    } finally {
      process.env.LOCALAPPDATA = was;
    }
  });
}

{
  const { treeLook, shownWires, previewPlayer, lineOffset, tierLook, isOpen } = require("../dist/perkState.js");
  const perk = (id, more = {}) => ({ id, slot: id, requires: [], levels: 1, points: 4, category: "Simple", ...more });
  const tree = [perk("root", { levels: 2, category: "Milestone" }), perk("side", { requires: ["root"] }), perk("top", { requires: ["root"], points: 9, category: "Master" })];
  const links = new Map([
    ["root", [
      { target: "side", wires: ["w1"], asks: [], together: false },
      { target: "top", wires: ["w2"], asks: ["side"], together: true },
      { target: "top", wires: ["w3"], asks: ["side"], together: false },
    ]],
  ]);
  const states = (look) => Object.fromEntries([...look.cells].map(([k, v]) => [k, v.state]));

  await check("perk trees: a perk opens by its level and by every perk it needs bought in full, as in the game", () => {
    const at = (level, bought = {}) => treeLook(tree, links, { level, bought: new Map(Object.entries(bought)) });
    assert.deepEqual(states(at(3)), { root: "RequirementNotMet", side: "RequirementNotMet", top: "RequirementNotMet" });
    assert.deepEqual(states(at(4)), { root: "Default", side: "Locked", top: "RequirementNotMet" });
    assert.deepEqual(states(at(9, { root: 1 })), { root: "PartiallyInvested", side: "Locked", top: "Locked" });
    assert.deepEqual(states(at(9, { root: 2, side: 1 })), { root: "FullyInvested", side: "Bought", top: "Default" });
    // A perk already bought stays open, whatever V's level has become.
    assert.equal(isOpen(tree[2], new Map(tree.map((p) => [p.id, p])), { level: 1, bought: new Map([["top", 1]]) }), true);
    // The Relic's perks ask for no attribute and know no half-bought look.
    assert.deepEqual(states(treeLook(tree, links, { level: 0, bought: new Map([["root", 1]]) }, true)).root, "Bought");
  });

  await check("perk trees: only the wires the game draws show, lit by what is bought", () => {
    assert.deepEqual(shownWires(tree, links).flatMap((w) => w.wires), ["w1", "w2"]);
    const loose = tree.map((p) => (p.id === "side" ? { ...p, requires: [] } : p));
    assert.deepEqual(shownWires(loose, links).flatMap((w) => w.wires), ["w3"]);
    const wires = (level, bought) => Object.fromEntries(treeLook(tree, links, { level, bought: new Map(Object.entries(bought)) }).wires);
    assert.deepEqual(wires(4, {}), { w1: "Default", w2: "Default" });
    assert.deepEqual(wires(4, { root: 2 }), { w1: "Available", w2: "Default" });
    assert.deepEqual(wires(9, { root: 2, side: 1 }), { w1: "Bought", w2: "Available" });
  });

  await check("perk trees: the previews, the red line and the tiers' texts", () => {
    assert.deepEqual(new Set(Object.values(states(treeLook(tree, links, previewPlayer("locked", tree))))), new Set(["RequirementNotMet"]));
    assert.deepEqual(new Set(Object.values(states(treeLook(tree, links, previewPlayer("ready", tree))))), new Set(["Default"]));
    assert.deepEqual(states(treeLook(tree, links, previewPlayer("bought", tree))), { root: "FullyInvested", side: "Bought", top: "FullyInvested" });
    const marks = [{ level: 4, height: 0 }, { level: 9, height: 500 }, { level: 15, height: 900 }, { level: 20, height: 1350 }];
    assert.deepEqual([3, 4, 9, 15].map((l) => -lineOffset(marks, l).line || 0), [0, 0, 500, 900]);
    // At level 20 the line is above the screen.
    assert.equal(lineOffset(marks, 20).line, -2160);
    assert.deepEqual([0, 1, 2, 3].map((t) => tierLook(marks, t, 9).asks), [false, false, true, false]);
    assert.equal(tierLook(marks, 0, 9).state, "Available");
    assert.equal(tierLook(marks, 1, 9).state, "Default");
  });

  const { perkText } = require("../dist/perkTrees.js");
  await check("perk trees: a perk's text gets its numbers, its keys as words, and no tags", () => {
    assert.equal(perkText("+{int_0}% speed for {float_1} sec.", { intValues: [20], floatValues: [1, 2.504] }), "+20% speed for 2.5 sec.");
    assert.equal(perkText('Press <Input actionName="QuickMelee" /> to <Rich color="X">Dash</>.<br>Now', undefined), "Press [Quick Melee] to Dash.\nNow");
    // A number the record does not give stays visible as missing.
    assert.equal(perkText("{float_3}", { floatValues: [1] }), "{float_3}");
  });

  const pe = require("../dist/perkEdit.js"), pp = require("../dist/perkProject.js");
  const ps = require("../dist/perkScreens.js"), cs = require("../dist/circuits.js"), { readCircuit } = require("../dist/circuitRead.js");
  // A picture of five thin lines side by side, as the game's circuits are: each box is [x, y, x2, y2].
  const picture = (w, h, boxes) => {
    const a = new Uint8Array(w * h);
    for (const [x, y, x2, y2] of boxes) for (let j = y; j < y2; j++) for (let i = x; i < x2; i++) a[j * w + i] = 255;
    return a;
  };
  const five = [-12, -6, 0, 6, 12], lines = (y) => five.map((o) => [10, y + o, 190, y + o + 2]);
  const bar = readCircuit("a|wire_bar", picture(200, 40, lines(20)), 200, 40);
  const bend = readCircuit("a|wire_bend", picture(200, 160, five.flatMap((o) => [[10, 20 + o, 170 - o, 22 + o], [168 - o, 20 + o, 170 - o, 150]])), 200, 160);
  const screenOf = (...perks) => ps.cleanScreen({ perks: perks.map(([id, x, y, needs = [], cell = "small"]) => ({ id, x, y, cell, needs: needs.map((n) => (typeof n === "string" ? { id: n } : n)) })) });
  await check("perk screens: a circuit's picture gives its two ends, its way, and where it can be longer", () => {
    assert.deepEqual([bar.ends.map((e) => e.dx).sort(), bar.print], [[-1, 1], undefined]);
    assert.ok(bar.across[0] < 30 && bar.across[1] > 170 && !bar.down, JSON.stringify(bar));
    assert.ok(bend.across && bend.down && bend.path.length >= 3, JSON.stringify(bend));
    for (const [x, y] of bend.path.slice(1, -1)) assert.ok((x <= bend.across[0] || x >= bend.across[1]) && (y <= bend.down[0] || y >= bend.down[1]), "a corner stands outside the straight lines");
    assert.equal(readCircuit("a|none", new Uint8Array(400), 20, 20), undefined);
    assert.equal(readCircuit("a|two", picture(200, 120, [...lines(20), ...lines(90)]), 200, 120), undefined, "two ribbons are no link");
  });
  await check("perk screens: a circuit between two perks reaches both, turned and as long as it must be", () => {
    for (const to of [{ x: 900, y: 500 }, { x: 500, y: 1100 }, { x: 100, y: 500 }]) {
      const from = { x: 500, y: 500, cell: "small" }, [first] = cs.fits([bar], from, { ...to, cell: "small" }), { path } = first.laid;
      assert.ok(Math.hypot(path[0][0] - 500, path[0][1] - 500) < 75 && Math.hypot(path.at(-1)[0] - to.x, path.at(-1)[1] - to.y) < 75, JSON.stringify(path));
      assert.ok(first.laid.grid && first.laid.w > 200, "longer than its picture");
      assert.equal(!!first.laid.turn, to.y !== 500);
    }
    assert.ok(cs.fits([bar, bend], { x: 500, y: 500, cell: "small" }, { x: 900, y: 900, cell: "small" }).every((f) => f.laid.part === "a|wire_bend"), "a straight one goes round no corner");
  });
  await check("perk screens: circuits keep off other perks, a picked one stays, and one that fits no more gives way", () => {
    const wiring = new ps.Wiring([bar, bend]), at = (d, i = 0) => wiring.all(d)[i].laid;
    const over = (laid, x, y) => cs.awayFrom(laid.path, [x, y]) < 60;
    const free = screenOf(["a", 500, 500], ["b", 1100, 1000, ["a"]]), first = at(free), corner = over(first, 1100, 500) ? [1100, 500] : [500, 1000];
    assert.ok(!over(at(screenOf(["a", 500, 500], ["b", 1100, 1000, ["a"]], ["c", ...corner])), ...corner), "it goes the other way round");
    const next = ps.nextCircuit(wiring.all(free)[0], 1), picked = ps.setWire(free, "a", "b", next);
    assert.ok(!cs.sameCircuit(at(picked), first) && cs.sameCircuit(at(picked), next) && wiring.all(picked)[0].picked);
    const level = wiring.all(ps.withPerk(picked, "b", { y: 500 }))[0];
    assert.deepEqual([level.picked, level.laid.part], [false, "a|wire_bar"]);
    assert.equal(at(ps.setWire(picked, "a", "b", undefined)).part, first.part);
    assert.equal(wiring.all(screenOf(["a", 500, 500], ["b", 560, 540, ["a"]]))[0].laid, undefined, "too close: none");
  });
  await check("perk screens: a design from a file is cleaned: names, circles, sizes, colors", () => {
    const d = ps.cleanScreen({ title: 5, points: { from: "gold", start: -4, each: 2.4 }, colors: { bought: "red", ready: "#ABCDEF" }, background: "url(x)", perks: [{ id: "a", x: -50, y: 9e9, cell: "constructor", cost: "2", needs: [{ id: "b" }, { id: "gone" }] }, { id: "b", needs: [{ id: "a", wire: { part: "..|x\"" } }, { id: "b" }] }, { id: "a" }, { id: "1x" }, { id: "x y" }], loose: [{ id: "c", part: "base\\g\\x.inkatlas|wire_1", turn: 7, w: 3, back: true }, { id: "c2", part: "no" }], texts: [{ id: "t", text: "Hi", size: 9999, color: "#12345" }] });
    assert.deepEqual([d.title, d.points, d.colors, d.background], ["", { from: "own", start: 0, each: 2 }, { ready: "#abcdef" }, "#05040a"]);
    assert.deepEqual(d.perks.map((p) => [p.id, p.x, p.y, p.cell, p.cost, p.levels.length, p.needs]), [["a", 0, 2160, "small", 1, 1, [{ id: "b" }]], ["b", 1920, 1080, "small", 1, 1, []]]);
    assert.deepEqual(d.loose, [{ id: "c", x: 1920, y: 1080, part: "base\\g\\x.inkatlas|wire_1", w: 8, lit: "Default" }]);
    assert.deepEqual([d.texts.length, d.texts[0].size, d.texts[0].color], [1, 300, "#5ef6ff"]);
    assert.deepEqual(ps.cleanScreen(d), d, "a clean one stays as it is");
    assert.deepEqual(ps.cleanScreen(null).perks, []);
  });
  await check("perk screens: moving, snapping, renaming and taking away keep the links right", () => {
    const d = screenOf(["a", 500, 500], ["b", 900, 500, ["a"]], ["c", 1300, 700, ["a", "b"]]);
    assert.equal(ps.mayLink(d, "c", "a"), "circle");
    assert.equal(ps.mayLink(d, "a", "c"), "already");
    const named = ps.renamePerk(d, "a", "Root");
    assert.deepEqual(named.perks.map((p) => p.needs.map((n) => n.id)), [[], ["Root"], ["Root", "b"]]);
    for (const bad of ["b", "a b", "1a", ""]) assert.equal(ps.renamePerk(d, "a", bad), d, bad);
    const less = ps.takeAway(d, new Set(["b"]));
    assert.deepEqual(less.perks.map((p) => [p.id, p.needs.map((n) => n.id)]), [["a", []], ["c", ["a"]]]);
    assert.deepEqual(ps.takeAway(d, new Set(["a>c"])).perks.map((p) => p.needs.length), [0, 1, 1], "a link alone");
    const moved = ps.moveBy(d, new Set(["a", "b"]), -9999, 40), [a, b] = moved.perks;
    assert.deepEqual([b.x - a.x, a.y, a.x > 0, moved.perks[2].x], [400, 540, true, 1300], "together, and not off the screen");
    assert.equal(ps.moveBy(d, new Set(["a"]), 0, 0), d);
    assert.deepEqual(ps.snap(d, d.perks[2], 908, 1204, 20), { x: 900, y: 1200, over: "b" });
    const spot = ps.freeSpot(d, { x: 900, y: 500 }, 142);
    assert.ok(d.perks.every((p) => Math.abs(p.x - spot.x) >= 212 || Math.abs(p.y - spot.y) >= 212), JSON.stringify(spot));
  });
  await check("perk screens: other colors keep the greys and how bright a part is", () => {
    const style = { "PerkWire.wireColor": { Default: [0.3, 0.1, 0.1, 1], Bought: [0.7, 0.5, 0.15, 1], Available: [0.4, 0.6, 0.7, 1] }, "PerkCell.fill": { Bought: [0.5, 0.5, 0.5, 0.4] }, "Other.color": { Bought: [1, 0, 0, 1] } };
    const now = ps.screenStyle(style, { bought: "#00ff00" });
    const [r, g, b] = now["PerkWire.wireColor"].Bought;
    assert.ok(g > r && g > b && g < 1);
    assert.deepEqual([now["PerkWire.wireColor"].Default, now["Other.color"].Bought], [[0.3, 0.1, 0.1, 1], [1, 0, 0, 1]]);
    const grey = now["PerkCell.fill"].Bought;
    assert.ok(Math.abs(grey[0] - grey[1]) < 0.01 && grey[3] === 0.4, JSON.stringify(grey));
    assert.equal(ps.screenStyle(style, {}), style);
  });
  await check("perk screens: each has its own file; a deleted one is not written again, a broken one says so", () => {
    const dir = fs.mkdtempSync(path.join(tmp, "perkscreens-"));
    assert.deepEqual(pp.listScreens(dir), []);
    const one = pp.addScreen(dir, "Net Running!", ps.emptyScreen("Net Running!")), two = pp.addScreen(dir, "net running", ps.emptyScreen("x"));
    assert.deepEqual([one, two, pp.addScreen(dir, "../..", ps.emptyScreen("x")), pp.addScreen(dir, "CON", ps.emptyScreen("x"))], ["net_running", "net_running_2", "screen", "con_screen"]);
    assert.equal(pp.keepScreen(dir, one, { ...ps.emptyScreen("Other"), perks: [] }), true);
    fs.rmSync(pp.screenFile(dir, two));
    assert.deepEqual([pp.keepScreen(dir, two, ps.emptyScreen("x")), pp.keepScreen(dir, "..\\x", ps.emptyScreen("x"))], [false, false]);
    fs.writeFileSync(pp.screenFile(dir, "screen"), "{");
    fs.writeFileSync(pp.screenFile(dir, "con_screen"), '{"version":2}');
    const all = pp.listScreens(dir);
    assert.deepEqual(all.map((s) => [s.id, s.design?.title]), [["con_screen", undefined], ["net_running", "Other"], ["screen", undefined]]);
    assert.match(all[0].error, /another version/);
    assert.match(all[2].error, /cannot be read/);
  });
  // Three rows: two small places and a large one in the first, one of each in the second, one on top.
  const perkPlaces = { A: ["T1", "Simple"], B: ["T1", "Simple"], M: ["T1", "Milestone"], C: ["T2", "Simple"], N: ["T2", "Milestone"], Top: ["T3", "Master"] };
  const gamePerk = (type, slot, requires = [], levels = 1) => {
    const [tierId, category] = perkPlaces[slot];
    return { id: `NewPerks.${type}`, type, slot, category, requires: requires.map((r) => `NewPerks.${r}`), levels, levelIds: Array.from({ length: levels }, (_, i) => `NewPerks.${type}_L${i}`), levelTexts: Array.from({ length: levels }, (_, i) => `${type} ${i + 1}`), name: type, tierId, tier: tierId, points: { T1: 4, T2: 9, T3: 15 }[tierId], icon: "UIIcon.X" };
  };
  const gameTree = { id: "BodyAttributeData", name: "Body", short: "BODY", relic: false, perks: [gamePerk("Root", "M", [], 2), gamePerk("Side", "A", ["Root"]), gamePerk("Next", "N", ["Root"], 3), gamePerk("End", "Top", ["Next"])] };
  const perkGame = {
    trees: [gameTree],
    icons: { "UIIcon.X": "a|x", "UIIcon.Y": "a|y" },
    tiers: [["T1", 4], ["T2", 9], ["T3", 15]].map(([id, points]) => ({ id, name: id, points })),
    places: Object.fromEntries(Object.entries(perkPlaces).map(([slot, [tier, category]]) => [slot, { id: `NewPerks.${slot}_Slot`, category, tier, relic: false }])),
    levels: Object.fromEntries(gameTree.perks.flatMap((g) => g.levelIds.map((l, i) => [l, { text: g.levelTexts[i], key: `LocKey#${i}`, effect: `${l}_E`, stats: [], more: true }]))),
    stats: [{ id: "BaseStats.Health", name: "Health", uses: ["+35"] }],
  };
  const P = (type) => `NewPerks.${type}`, perksNow = (changes) => new Map(pe.changedTree(perkGame, gameTree, changes).perks.map((x) => [x.type, x]));
  await check("perk trees: a moved perk takes the place's row and kind, and the perk that stood there goes the other way", () => {
    const moved = pe.movePerk(perkGame, gameTree, {}, P("Side"), "C");
    assert.deepEqual(moved, { [P("Side")]: { slot: "C", tier: "T2" } });
    const swapped = pe.movePerk(perkGame, gameTree, moved, P("Side"), "N"), now = perksNow(swapped);
    assert.deepEqual([now.get("Side").slot, now.get("Side").category, now.get("Next").slot, now.get("Next").category, now.get("Next").tierId], ["N", "Milestone", "C", "Simple", "T2"]);
    // Back where it was: nothing is left of the change.
    assert.deepEqual(pe.movePerk(perkGame, gameTree, moved, P("Side"), "A"), {});
    assert.equal(pe.movePerk(perkGame, gameTree, moved, P("Side"), "Nowhere"), moved);
  });
  await check("perk trees: a need that would go in a circle is refused, and one without a line is named", () => {
    const perks = gameTree.perks;
    assert.equal(pe.mayNeed(perks, P("Side"), P("Next")), "yes");
    assert.equal(pe.mayNeed(perks, P("Root"), P("Next")), "already");
    assert.equal(pe.mayNeed(perks, P("End"), P("Root")), "circle", "End needs Next, which needs Root");
    const links = new Map([["M", [{ target: "A", wires: ["1"], asks: [], together: true }, { target: "N", wires: ["2"], asks: [], together: true }]], ["N", [{ target: "Top", wires: ["3"], asks: [], together: true }]]]);
    assert.deepEqual(pe.bareNeeds(perks, links), []);
    assert.deepEqual(pe.bareNeeds([...perksNow(pe.movePerk(perkGame, gameTree, {}, P("Side"), "B")).values()], links), [{ from: P("Root"), to: P("Side") }]);
  });
  await check("perk trees: a perk taken out is needed no more, and put back it is needed again", () => {
    const out = pe.takeOutPerk({}, P("Next"));
    assert.deepEqual([perksNow(out).has("Next"), perksNow(out).get("End").requires], [false, []]);
    assert.deepEqual(pe.resetPerk(perkGame, gameTree, out, P("Next")), {});
    // Another perk stands in its place by now: that one goes home.
    const taken = pe.movePerk(perkGame, gameTree, out, P("Side"), "N"), back = perksNow(pe.resetPerk(perkGame, gameTree, taken, P("Next")));
    assert.deepEqual([back.get("Next").slot, back.get("Side").slot], ["N", "A"]);
    // Reset when its own need has come to need it: that need is left out.
    const turned = { [P("Side")]: { requires: [] }, [P("Root")]: { requires: [P("Side")] } };
    assert.deepEqual(perksNow(pe.resetPerk(perkGame, gameTree, turned, P("Side"))).get("Side").requires, []);
  });
  await check("perk trees: changes from a file are cleaned before they reach a tweak or a script", () => {
    const dirty = { "NewPerks.Root": { name: "x".repeat(300), slot: 'A"', icon: "UIIcon.Y\n  $type: Evil", requires: ["NewPerks.Root", "NewPerks.Side", "a b"], levels: [{ of: "no id" }, { stats: [{ stat: "BaseStats.Health", kind: "Odd", value: 2 }, { stat: "x", kind: "Additive", value: 1 }, { stat: "BaseStats.Health", kind: "Additive", value: null }] }, {}, {}, {}] }, "bad key": { out: true }, "NewPerks.Side": { out: "yes" } };
    const clean = pe.cleanChanges(dirty);
    assert.deepEqual(Object.keys(clean), ["NewPerks.Root"]);
    assert.deepEqual([clean["NewPerks.Root"].name.length, clean["NewPerks.Root"].slot, clean["NewPerks.Root"].icon, clean["NewPerks.Root"].requires], [200, undefined, undefined, ["NewPerks.Side"]]);
    assert.deepEqual(clean["NewPerks.Root"].levels, [{ stats: [] }, { stats: [{ stat: "BaseStats.Health", kind: "Additive", value: 2 }] }, { stats: [] }]);
    for (const v of [undefined, null, [], "x", 3]) assert.deepEqual(pe.cleanChanges(v), {});
  });
  await check("perk trees: the tweak says only what is changed, copies other perks' effects, and writes stats of its own", () => {
    const changes = {
      [P("Side")]: { slot: "C", tier: "T2", name: 'A "b"\n', icon: "UIIcon.Y", levels: [{ of: P("Next_L2") }, { stats: [{ stat: "BaseStats.Health", kind: "AdditiveMultiplier", value: 0.25 }] }] },
      [P("Root")]: { levels: [{ of: P("Root_L0"), text: "Mine" }, { of: P("Root_L1") }] },
      [P("Next")]: { out: true },
    };
    const t = pe.perkTweak(perkGame, changes, "my_mod");
    for (const line of ["NewPerks.BodyAttributeData.perks:\n  - !remove NewPerks.Next\n", "NewPerks.Side.slot: NewPerks.C_Slot\n", "NewPerks.Side.tier: T2\n", 'NewPerks.Side.loc_name_key: "A \\"b\\"\\n"\n', "NewPerks.Side.perkIcon: UIIcon.Y\n", "NewPerks.Side.levels: [ my_mod.Side_Level1, my_mod.Side_Level2 ]\n", "NewPerks.End.requiresPerks: []\n", 'NewPerks.Root_L0.loc_desc_key: "Mine"\n', "my_mod.Side_Level1_Effect:\n  $base: NewPerks.Next_L2_E\n", '  loc_desc_key: "Health +25%"\n', "      modifierType: AdditiveMultiplier\n      value: 0.25\n"]) assert.ok(t.includes(line), `${line}\n---\n${t}`);
    for (const no of ["Side.category", "Side.requiresPerks", "Root.levels", "undefined"]) assert.ok(!t.includes(no), no);
  });
  await check("perk trees: the script puts right only what a save could have against the change", () => {
    const script = (changes) => (pe.perkScript(perkGame, changes, "my_mod")?.match(/(TakeBack|Cap|Close)\(data, [\w.]+|UnlockFreeNewPerks\([\w.]+/g) ?? []).map((l) => l.replace(/\(data, gamedataNewPerkType\.|\(gamedataAttributeDataType\./, " "));
    assert.equal(pe.perkScript(perkGame, { [P("Side")]: { name: "x", slot: "B" } }, "my_mod"), undefined);
    const body = "UnlockFreeNewPerks BodyAttributeData";
    assert.deepEqual(script({ [P("Next")]: { out: true } }), ["TakeBack Next", body]);
    assert.deepEqual(script({ [P("Next")]: { levels: [{ of: P("Next_L0") }] } }), ["Cap Next", body]);
    assert.deepEqual(script({ [P("Side")]: { tier: "T2" } }), ["Close Side", body]);
    // More levels to buy before what is behind it opens; fewer, or a lower tier, open it at once.
    assert.deepEqual(script({ [P("Root")]: { levels: [{ of: P("Root_L0") }, { of: P("Root_L1") }, { stats: [] }] } }), ["Close Side", "Close Next", body]);
    assert.deepEqual(script({ [P("End")]: { tier: "T1" } }), [body]);
  });
  await check("perk trees: Apply writes the tweak and the script, leaves a file of the modder's own to a question, and Back takes only its own out", async () => {
    const dir = fs.mkdtempSync(path.join(tmp, "perks-")), file = (m) => path.join(dir, "source", "resources", ...m.path.split("\\"));
    pp.writePerks(dir, { ...pp.readPerks(dir), changes: { [P("Next")]: { out: true } } });
    const done = await pp.applyPerks(perkGame, dir, "My Mod", pp.readPerks(dir));
    pp.writePerks(dir, done);
    assert.deepEqual(done.made.map((m) => path.extname(m.path)), [".yaml", ".reds"]);
    assert.equal(pp.readPerks(dir).applied, pp.changesKey(pp.readPerks(dir).changes));
    // A change that asks for no script takes the last one out.
    const second = await pp.applyPerks(perkGame, dir, "My Mod", { ...done, changes: { [P("Side")]: { name: "x" } } });
    assert.deepEqual([second.made.length, fs.existsSync(file(done.made[1]))], [1, false]);
    fs.appendFileSync(file(second.made[0]), "# mine\n");
    assert.deepEqual(pp.foreignPerks(dir, "My Mod", second), [second.made[0].path]);
    assert.deepEqual(pp.takeOutPerks(dir, second).made, []);
    assert.ok(fs.existsSync(file(second.made[0])), "the modder's own change stays");
    fs.writeFileSync(pp.perksFile(dir), '{"version":2}');
    assert.throws(() => pp.readPerks(dir), /another version/);
  });
  const atlasOf = (slots, relic) => ({ places: slots.map((slot) => ({ slot })) });
  const withPlaces = { ...perkGame, art: { attribute: atlasOf(Object.keys(perkGame.places).filter((s) => !perkGame.places[s].relic)), relic: atlasOf([]) } };
  await check("perk trees: two stats of one name are told apart by the record's own word", () => {
    const stats = [["BaseStats.Health", "Health"], ["BaseStats.Poise", "Health"], ["BaseStats.AimInTime", "ADS Time"], ["BaseStats.AimTime", "ADS Time"], ["BaseStats.Armor", "Armor"]].map(([id, name]) => ({ id, name, uses: [] }));
    assert.deepEqual(stats.map((s) => pe.statNote({ stats }, s.id)), ["", "Poise", "AimInTime", "AimTime", ""]);
    assert.equal(pe.statNote({ stats }, "BaseStats.None"), "");
  });
  await check("perk trees: a new perk goes to an empty place, moves, links and leaves as the game's own do", () => {
    const empty = pe.emptyPlaces(withPlaces, gameTree, {});
    assert.ok(empty.length, "the test's tree has an empty place");
    assert.equal(pe.addPerk(withPlaces, gameTree, {}, {}, gameTree.perks[0].slot), undefined, "never over another");
    const made = pe.addPerk(withPlaces, gameTree, {}, { "New.perk_1": { tree: gameTree.id, name: "Old" } }, empty[0]);
    assert.equal(made.id, "New.perk_2", "not the name of one a save may have");
    made.changes[made.id].tier = "NewPerks.T1";
    let c = { ...made.changes, [P("End")]: { requires: [made.id] } };
    assert.deepEqual(pe.tidyChanges(withPlaces, pe.cleanChanges(JSON.parse(JSON.stringify(c)))), c);
    const now = pe.changedTree(withPlaces, gameTree, c).perks, one = now.find((p) => p.id === made.id);
    assert.deepEqual([now.length, one.slot, one.levels, one.name, now.find((p) => p.id === P("End")).requires], [gameTree.perks.length + 1, empty[0], 1, "New Perk", [made.id]]);
    c = pe.movePerk(withPlaces, gameTree, c, made.id, gameTree.perks[0].slot);
    assert.deepEqual([c[made.id].slot, c[gameTree.perks[0].id].slot], [gameTree.perks[0].slot, empty[0]], "the two change places");
    const back = pe.resetPerk(withPlaces, gameTree, c, gameTree.perks[0].id);
    assert.deepEqual([back[made.id].slot, back[gameTree.perks[0].id]], [empty[0], undefined]);
    assert.ok(pe.changedTree(withPlaces, gameTree, { "New.perk_1": { ...c[made.id], tier: undefined } }).perks.at(-1).tierId, "never without a tier");
    const gone = pe.takeOutPerk(c, made.id);
    assert.deepEqual([gone[made.id], gone[P("End")].requires], [undefined, []]);
    for (const bad of [{ "New.perk_1": { slot: "A" } }, { "New.perk_0": { fresh: gameTree.id, slot: "A" } }, { "New.x": { name: "y" } }, { "New.perk_1": { fresh: "a b", slot: "A" } }]) assert.deepEqual(pe.cleanChanges(bad), {}, JSON.stringify(bad));
    assert.deepEqual(pe.tidyChanges(withPlaces, { "New.perk_1": { fresh: "NoTree", slot: empty[0] } }), {});
  });
  await check("perk trees: a new perk has a whole record and its place in the script; one taken out gives its points back until it is forgotten", async () => {
    const slot = pe.emptyPlaces(withPlaces, gameTree, {})[0], { changes } = pe.addPerk(withPlaces, gameTree, {}, {}, slot);
    const two = pe.addPerk(withPlaces, gameTree, { [P("Next")]: { out: true }, ...changes }, {}, pe.changedTree(withPlaces, gameTree, {}).perks.find((p) => p.id === P("Next")).slot);
    const all = { ...two.changes, "New.perk_1": { ...changes["New.perk_1"], requires: ["New.perk_2"], name: 'Say "hi"', levels: [{}, { of: P("Root_L0") }] } };
    const t = pe.perkTweak(withPlaces, all, "my_mod"), s = pe.perkScript(withPlaces, all, "my_mod");
    for (const line of ["  - !append-once NewPerks.my_mod_perk_1\n", "NewPerks.my_mod_perk_1:\n  $type: NewPerk\n  attribute: NewPerks.BodyAttributeData\n", "  enumName: my_mod_perk_1\n", '  loc_name_key: "Say \\"hi\\""\n', "  requiresPerks: [ NewPerks.my_mod_perk_2 ]\n", "  levels: [ my_mod.perk_1_Level1, my_mod.perk_1_Level2 ]\n", "my_mod.perk_1_Level2:\n  $base: NewPerks.Root_L0\n"]) assert.ok(t.includes(line), `${line}\n---\n${t}`);
    assert.ok(s.includes('all = [n"my_mod_perk_2", n"my_mod_perk_1"];'), "the one that is needed comes first");
    assert.ok(!/gone = |undefined|\/\/[A-Z]+\/\//.test(s), s);
    assert.ok(s.indexOf("EdgePerksKeep.Before(data)") < s.indexOf("UnlockFreeNewPerks(gamedata") && s.indexOf("UnlockFreeNewPerks(gamedata") < s.indexOf("EdgePerksKeep.After(data, lost)"));
    const dir = fs.mkdtempSync(path.join(tmp, "perks-")), ask = (setup) => pp.applyPerks(withPlaces, dir, "My Mod", setup);
    const first = await ask({ version: 1, changes, made: [] });
    assert.deepEqual(first.born, { "New.perk_1": { tree: gameTree.id, name: "New Perk" } });
    const key = (x) => pp.changesKey(x.changes, [], x.born);
    assert.equal(first.applied, key(first));
    const out = { ...first, changes: {} };
    assert.notEqual(out.applied, key(out), "taking it out is a change");
    pp.writePerks(dir, await ask(out));
    const second = pp.readPerks(dir), text = (i) => fs.readFileSync(path.join(dir, "source", "resources", ...second.made[i].path.split("\\")), "utf8");
    assert.equal(second.applied, key(second));
    assert.ok(text(1).includes('gone = [n"my_mod_perk_1"];') && !text(1).includes("all = ") && text(0).includes("  levels: []\n") && !text(0).includes("append-once"), text(0));
    assert.deepEqual(pp.takeOutPerks(dir, second).born, second.born, "Back keeps the name from being used again");
    const forgotten = pp.forgetPerk(second, "New.perk_1");
    assert.equal(forgotten.born, undefined);
    assert.deepEqual((await ask(forgotten)).made, []);
  });
  // A screen of the game with two small places, and the same as the Relic's.
  const cellOf = (size, more = []) => [{ kind: "image", m: [1, 0, 0, 1, 0, 0], w: size, h: size, atlas: "base\\g\\perks.inkatlas", part: "frame", tint: [1, 1, 1, 1], opacity: 1, around: 1, bind: { tintColor: "PerkCell.fill" } }, ...more];
  const gameWire = { id: "w1", name: "", kind: "image", m: [1, 0, 0, 1, 600, 480], w: 200, h: 40, atlas: "a", part: "wire_bar", tint: [1, 1, 1, 1], opacity: 1, around: 1 };
  const gamePlaces = [["M", 480, 433, 133, 142, 0], ["A", 833, 433, 133, 142, 0]].map(([slot, x, y, w, h, cell]) => ({ slot, m: [1, 0, 0, 1, x, y], w, h, cell }));
  const gameScreen = { w: 3840, h: 2160, pieces: [{ piece: gameWire }, { piece: { ...gameWire, id: "w2", m: [1, 0, 0, 1, 604, 470] } }], places: gamePlaces, cells: [cellOf(133)], links: { M: [{ target: "A", wires: ["w2"], asks: ["N"], together: true }, { target: "A", wires: ["w1"], asks: [], together: true }] }, marks: [] };
  const screenGame = { ...perkGame, art: { attribute: gameScreen, relic: gameScreen, style: { "PerkWire.wireColor": { Default: [0.3, 0.1, 0.1, 1], Bought: [0.7, 0.5, 0.15, 1] }, "PerkCell.fill": { Bought: [0.5, 0.4, 0.1, 1] } }, circuits: [bar, bend], parts: {}, textures: [], fonts: [] } };
  const wiresOf = (d) => new ps.Wiring([bar, bend]).all(d);
  await check("perk screens: a tree copied from the game keeps the game's own circuits while the two perks stand as they did", () => {
    const d = ps.screenFrom(screenGame, { ...gameTree, perks: gameTree.perks.slice(0, 2) }, "My Body"), [w] = wiresOf(d);
    assert.deepEqual([w.laid.x, w.laid.y, w.laid.w, w.laid.grid, w.picked], [700, 500, 200, undefined, false], "where the game has it, and the one it shows here, of two");
    assert.ok(w.laid.path[0][0] < w.laid.path.at(-1)[0], "from the first to the second");
    assert.deepEqual(ps.cleanScreen(d), d);
    const away = ps.withPerk(d, "Side", { x: 1000 });
    assert.ok(wiresOf(away)[0].laid.grid, "moved: the editor's own, longer");
    assert.ok(wiresOf(ps.withPerk(d, "Side", { cell: "medium" }))[0].laid.grid, "another frame: no longer the game's");
    assert.deepEqual(wiresOf(ps.moveBy(away, new Set(["Side"]), -100, 0))[0].laid, w.laid, "and back");
    // Another one picked, and given back to the editor.
    const down = ps.withPerk(d, "Side", { y: 900 }), other = ps.setWire(down, "Root", "Side", ps.nextCircuit(wiresOf(down)[0], 1));
    assert.ok(wiresOf(other)[0].picked && ps.cleanScreen(other).perks[1].needs[0].as);
    assert.equal(JSON.stringify(ps.setWire(other, "Root", "Side", undefined)), JSON.stringify(down));
  });
  const psg = require("../dist/perkScreenScript.js");
  await check("perk screens: the script for the game has every perk, link, circuit and text, and no text can break out of it", () => {
    const design = ps.cleanScreen({
      title: 'Net "9"\n\\', colors: { bought: "#00ff00" }, points: { from: "own", start: 3, each: 2 },
      perks: [{ id: "a", x: 500, y: 500, name: "One", icon: "UIIcon.X", levels: [{ of: P("Root_L0") }, {}] }, { id: "b", x: 1100, y: 500, name: "Two", levels: [{ stats: [{ stat: "BaseStats.Health", kind: "Additive", value: 5 }] }], needs: [{ id: "a" }] }],
      loose: [{ id: "c", x: 2000, y: 900, part: "a|wire_bend", turn: 1, flip: true, lit: "Bought" }], texts: [{ id: "t", x: 900, y: 200, text: "LocKey#5", size: 40 }],
    });
    const { script, tweak } = psg.screenFiles(screenGame, [{ id: "net", design }], "my_mod");
    for (const line of [
      "module EdgePerkScreens.my_mod\n", 's.title = "Net \\"9\\"\\n\\\\";', "s.start = 3;", 's.Paint(n"PerkWire.wireColor", n"Bought", HDRColor(', 's.Perk(n"a", n"net.a", n"my_mod_net_a", 0, 500.0, 500.0, 1, "One")', '.Icon(r"a", n"x")',
      '.Level("Root 1", t"my_mod.net_a_Level1_Effect", "LocKey#0", t"")', '.Level("", t"")', '.Level("Health +5", t"my_mod.net_b_Level1_Effect")', '.Needs(n"a");', 's.Wire(n"a", n"b", false, r"a", n"wire_bar", ', ".Longer(", 's.Decor(n"Bought", r"a", n"wire_bend", ', ".Turned(1, true)", 's.Text("LocKey#5", 900.0, 200.0, 40, ',
      "protected cb func OnEdgePerks_my_mod_net(", "@wrapMethod(NewPerksCategoriesGameController)",
    ]) assert.ok(script.includes(line), `${line}\n---\n${script.slice(0, 6000)}`);
    assert.ok(!/\/\/[A-Z]+\/\/|undefined|NaN/.test(script), "nothing left to fill in");
    assert.ok(tweak.includes("my_mod.net_a_Level1_Effect:\n  $base: NewPerks.Root_L0_E\n") && !tweak.includes("net_a_Level2"), tweak);
    // No button, and nothing a perk does by itself: neither stands in the files.
    const bare = psg.screenFiles(screenGame, [{ id: "net", design: ps.cleanScreen({ button: false, perks: [{ id: "a", levels: [{}] }] }) }], "9lives");
    assert.ok(bare.tweak === undefined && !bare.script.includes("NewPerksCategoriesGameController") && bare.script.includes("module EdgePerkScreens.m_9lives\n") && !bare.script.includes("TweakXL"));
    assert.equal(psg.screenFiles(screenGame, [], "my_mod"), undefined);
  });
  await check("perk screens: Apply writes them beside the trees, Back takes them out, and a broken one stops it", async () => {
    const dir = fs.mkdtempSync(path.join(tmp, "perkgame-")), here = (m) => fs.existsSync(path.join(dir, "source", "resources", ...m.path.split("\\")));
    const d = ps.cleanScreen({ title: "Net", perks: [{ id: "a", levels: [{}] }] }), id = pp.addScreen(dir, "Net", d), apply = (setup) => pp.applyPerks(screenGame, dir, "My Mod", setup, pp.screensToMake(dir));
    const one = await apply(pp.readPerks(dir));
    assert.deepEqual(one.made.map((m) => m.path), ["r6\\scripts\\my_mod\\perk_screens.reds"]);
    const key = pp.changesKey({}, pp.screensToMake(dir));
    assert.equal(one.applied, key);
    pp.keepScreen(dir, id, { ...d, title: "Other" });
    assert.notEqual(pp.changesKey({}, pp.screensToMake(dir)), key, "a changed screen is not applied yet");
    const both = await apply({ ...one, changes: { [P("Side")]: { name: "x" } } });
    assert.deepEqual(both.made.map((m) => path.basename(m.path)), ["perk_trees.yaml", "perk_screens.reds"]);
    fs.writeFileSync(pp.screenFile(dir, "broken"), "{");
    assert.throws(() => pp.screensToMake(dir), /broken.*cannot be read/);
    fs.rmSync(pp.screenFile(dir, "broken"));
    fs.rmSync(pp.screenFile(dir, id));
    const less = await apply(both);
    assert.deepEqual([less.made.length, here(both.made[1]), here(both.made[0])], [1, false, true], "a deleted screen leaves the game's files too");
    pp.takeOutPerks(dir, less);
    assert.ok(!here(both.made[0]));
  });

  const { inkDrawables, canvasBox, slotBox, InkHandles } = require("../dist/inkLayout.js");
  const none = { left: 0, top: 0, right: 0, bottom: 0 };
  await check("ink layout: anchors, margins and slots place a widget as the game does", () => {
    const l = (anchor, X, Y, margin = {}) => ({ anchor, anchorPoint: { X, Y }, margin: { ...none, ...margin } });
    assert.deepEqual(canvasBox(l("Centered", 0.5, 0.5, { left: 10 }), 100, 50, 1000, 500), { x: 460, y: 225, w: 100, h: 50 });
    assert.deepEqual(canvasBox(l("BottomRight", 1, 1, { right: 5, bottom: 7 }), 100, 50, 1000, 500), { x: 895, y: 443, w: 100, h: 50 });
    // The other side's margin is nothing to it, but for the top's at the middle of the bottom (the game's Rookie perks and their circuits).
    assert.deepEqual(canvasBox(l("CenterRight", 1, 0.5, { left: 9, bottom: 10 }), 100, 50, 1000, 500), { x: 900, y: 215, w: 100, h: 50 });
    assert.deepEqual(canvasBox(l("BottomCenter", 0, 1, { left: 76, top: 18 }), 100, 50, 1000, 500), { x: 576, y: 468, w: 100, h: 50 });
    assert.deepEqual(canvasBox(l("Fill", 0, 0, { left: 10, right: 20 }), 1, 1, 1000, 500), { x: 10, y: 0, w: 970, h: 500 });
    assert.deepEqual(slotBox({ HAlign: "Center", VAlign: "Fill", margin: none }, 100, 50, { x: 200, y: 0, w: 300, h: 80 }), { x: 300, y: 0, w: 100, h: 80 });
  });

  await check("ink layout: hidden widgets stay out unless asked for, opacity goes down, and the last child is the lowest", () => {
    let n = 0;
    const layout = { anchor: "TopLeft", anchorPoint: { X: 0, Y: 0 }, margin: none, HAlign: "Fill", VAlign: "Fill" };
    const widget = (type, name, more = {}, kids) => ({
      HandleId: String(n++),
      Data: { $type: `ink${type}Widget`, name: { $value: name }, visible: 1, opacity: 1, size: { X: 10, Y: 10 }, layout, tintColor: { Red: 1, Green: 1, Blue: 1, Alpha: 1 }, renderTransform: { translation: { X: 0, Y: 0 }, scale: { X: 1, Y: 1 }, shear: { X: 0, Y: 0 }, rotation: 0 }, renderTransformPivot: { X: 0.5, Y: 0.5 }, ...more, ...(kids ? { children: { HandleId: String(n++), Data: { children: kids } } } : {}) },
    });
    const root = widget("Canvas", "root", { opacity: 0.5, size: { X: 100, Y: 100 }, childOrder: "Backward" }, [widget("Rectangle", "a"), widget("Rectangle", "b"), widget("Rectangle", "gone", { visible: 0 })]);
    const handles = new InkHandles(root);
    const options = { partSize: () => undefined };
    const got = inkDrawables(handles, handles.get(root), options);
    assert.deepEqual(got.map((d) => [d.name, d.around]), [["b", 0.5], ["a", 0.5]]);
    const gone = handles.children(handles.get(root))[2];
    assert.equal(inkDrawables(handles, handles.get(root), { ...options, keep: new Set([handles.id(gone)]) }).length, 3);
  });

  await check("ink layout: the game's panels, with their children's margins, what is shared out, grids and rooms kept", () => {
    let n = 0;
    const side = (left, top, right, bottom) => ({ left, top, right, bottom });
    const widget = (type, name, layout = {}, more = {}, kids) => ({
      HandleId: String(n++),
      Data: { $type: `ink${type}Widget`, name: { $value: name }, visible: 1, opacity: 1, size: { X: 10, Y: 10 }, layout: { anchor: "TopLeft", anchorPoint: { X: 0, Y: 0 }, margin: none, HAlign: "Fill", VAlign: "Fill", ...layout }, tintColor: { Red: 1, Green: 1, Blue: 1, Alpha: 1 }, renderTransform: { translation: { X: 0, Y: 0 }, scale: { X: 1, Y: 1 }, shear: { X: 0, Y: 0 }, rotation: 0 }, renderTransformPivot: { X: 0.5, Y: 0.5 }, ...more, ...(kids ? { children: { HandleId: String(n++), Data: { children: kids } } } : {}) },
    });
    const at = (root, options = { panels: true }) => {
      const handles = new InkHandles(root);
      return Object.fromEntries(inkDrawables(handles, handles.get(root), { full: true, partSize: () => ({ w: 40, h: 40 }), ...options }).map((d) => [d.name, [d.m[4], d.m[5], d.w, d.h].map(Math.round)]));
    };
    const canvas = (...kids) => widget("Canvas", "root", {}, { size: { X: 100, Y: 100 } }, kids);
    const box = (name, layout, more) => widget("Rectangle", name, layout, more);
    const fit = { fitToContent: 1 };

    const row = (more, ...kids) => canvas(widget("HorizontalPanel", "row", {}, { ...fit, ...more }, kids));
    assert.deepEqual(at(row({ childMargin: side(3, 0, 2, 0) }, box("a"), box("b"))), { a: [3, 0, 10, 10], b: [18, 0, 10, 10] });
    assert.deepEqual(at(row({ childMargin: side(3, 0, 2, 0) }, box("a"), box("b")), {}), { a: [0, 0, 10, 10], b: [10, 0, 10, 10] }, "ads and perks as before");
    assert.deepEqual(at(row({ childOrder: "Backward" }, box("a"), box("b"))), { a: [10, 0, 10, 10], b: [0, 0, 10, 10] });
    assert.deepEqual(at(row({}, box("gone", {}, { visible: 0, affectsLayoutWhenHidden: 1 }), box("b"))), { b: [10, 0, 10, 10] });

    // 90 left of 100, one part and two.
    const shares = canvas(widget("HorizontalPanel", "row", { anchor: "Fill" }, {}, [box("a"), box("b", { sizeRule: "Stretch", sizeCoefficient: 1 }), box("c", { sizeRule: "Stretch", sizeCoefficient: 2 })]));
    assert.deepEqual(at(shares), { a: [0, 0, 10, 100], b: [10, 0, 30, 100], c: [40, 0, 60, 100] });

    const cells = (orientation) => canvas(widget("UniformGrid", "grid", {}, { ...fit, orientation, wrappingWidgetCount: 2 }, [box("a"), box("b", {}, { size: { X: 20, Y: 15 } }), box("c")]));
    assert.deepEqual(at(cells("Horizontal")), { a: [0, 0, 20, 15], b: [20, 0, 20, 15], c: [0, 15, 20, 15] });
    assert.deepEqual(at(cells("Vertical")), { a: [0, 0, 20, 15], b: [0, 15, 20, 15], c: [20, 0, 20, 15] });

    // A frame round a text or a box takes its size and gives none.
    const frame = canvas(widget("Flex", "flex", {}, fit, [box("a"), widget("Image", "frame", {}, { useNineSliceScale: 1, ...fit })]));
    assert.deepEqual(at(frame).a, [0, 0, 10, 10]);

    // Held at the right, the left margin says nothing.
    assert.deepEqual(at(canvas(box("a", { anchor: "TopRight", anchorPoint: { X: 1, Y: 0 }, margin: side(50, 4, 6, 9) }))), { a: [84, 4, 10, 10] });
  });
}

{
  const near = (a, b, why) => a.forEach((n, i) => assert.ok(Math.abs(n - b[i]) < 1e-6, `${why}: ${a} for ${b}`));
  const play = require("../dist/inkPlay.js"), adsFile = require("../dist/ads.js"), { inkDrawables, InkHandles } = require("../dist/inkLayout.js");

  await check("ads: every easing starts at 0 and ends at 1, and its mode turns it around", () => {
    for (const curve of ["Linear", "Quadratic", "Qubic", "Quartic", "Quintic", "Sinusoidal", "Exponential", "Circular", "Back", "Elastic"])
      for (const mode of ["EasyIn", "EasyOut", "EasyInOut", "EasyOutIn"]) near([play.inkEase(mode, curve, 0), play.inkEase(mode, curve, 1)], [0, 1], `${mode} ${curve}`);
    near(["EasyIn", "EasyOut", "EasyInOut", "EasyOutIn"].map((m) => play.inkEase(m, "Quadratic", 0.25)), [0.0625, 0.4375, 0.125, 0.375], "a quarter of the way");
  });

  await check("ads: a wipe and a gradient run down at 0 degrees and to the right at 90, and a wipe is turned round from 180 on", () => {
    near(play.inkDown(0), [0, 1], "down");
    near(play.inkDown(90), [1, 0], "right");
    near(play.inkDown(180), [0, -1], "up");
    assert.deepEqual([0, 90, 179, 180, 270, 359, 360, -90].map(play.wipeTurned), [false, false, false, true, true, true, false, true]);
    // All shown is always the picture whole, whatever the angle.
    near([adsFile.wipeValue(1, 30), adsFile.wipeValue(0, 30), adsFile.wipeValue(1, 210), adsFile.wipeValue(0, 210)], [0, 1, 1, 0], "a wipe's value");
  });

  const w = (type, name, more = {}, kids) => ({
    $type: `ink${type}Widget`, name, visible: 1, opacity: 1, size: { X: 100, Y: 50 },
    layout: { anchor: "TopLeft", anchorPoint: { X: 0, Y: 0 }, margin: { left: 0, top: 0, right: 0, bottom: 0 }, HAlign: "Fill", VAlign: "Fill" },
    tintColor: { Red: 1, Green: 1, Blue: 1, Alpha: 1 }, renderTransform: { translation: { X: 0, Y: 0 }, scale: { X: 1, Y: 1 }, shear: { X: 0, Y: 0 }, rotation: 0 }, renderTransformPivot: { X: 0, Y: 0 }, effects: [],
    ...more, ...(kids ? { children: { children: kids } } : {}),
  });

  await check("ads: before its first step a value is what the step starts from, after the last what it ended at, and a hidden widget comes on time", () => {
    const root = w("Canvas", "root", {}, [w("Rectangle", "a"), w("Rectangle", "b", { visible: 0 }), w("Rectangle", "c", { effects: [{ $type: "inkLinearWipeEffect", effectName: "W", angle: 0, transition: 0.7, isEnabled: 1 }] })]);
    const timed = { mode: "EasyIn", curve: "Linear" };
    const p = new play.InkPlay(root, {
      name: "s",
      targets: [
        { path: [0], steps: [{ what: "Transparency", from: 1, to: 0, start: 4, duration: 2, ...timed }, { what: "Transparency", from: 0, to: 1, start: 1, duration: 2, ...timed }] },
        { path: [1], steps: [], toggles: [3, 7] },
        { path: [2], steps: [{ what: "Effect", effect: "LinearWipe", name: "W", param: "transition", from: 0, to: 1, start: 2, duration: 4, ...timed }] },
      ],
    });
    const [a, b, c] = root.children.children, seen = (t) => (p.at(t), [a.opacity, Number(b.visible), c.effects[0].transition]);
    assert.equal(p.length, 7);
    near(seen(0), [0, 0, 0], "waits");
    near(seen(2), [0.5, 0, 0], "half in");
    near(seen(3.5), [1, 1, 0.375], "stays, and the second is there");
    near(seen(5), [0.5, 1, 0.75], "half out");
    near(seen(9), [0, 0, 1], "after the end");
    near(seen(2), [0.5, 0, 0], "and back again");
  });

  await check("ads: a mask cuts what stands beside it, effects change their widget as one picture, and a slant is laid out", () => {
    const root = w("Canvas", "root", {}, [
      w("Rectangle", "wiped", { effects: [{ $type: "inkLinearWipeEffect", effectName: "W", isEnabled: 1 }, { $type: "inkBoxBlurEffect", isEnabled: 0 }, { $type: "inkCensorshipEffect", isEnabled: 1 }] }),
      w("Canvas", "cut", {}, [w("Mask", "mask", { opacity: 0.01, texturePart: "m" }), w("Rectangle", "inside")]),
      w("Rectangle", "slanted", { renderTransform: { translation: { X: 5, Y: 0 }, scale: { X: 2, Y: 1 }, shear: { X: 0.5, Y: 0 }, rotation: 0 } }),
    ]);
    const list = inkDrawables(new InkHandles(undefined), root, { full: true, partSize: () => undefined });
    assert.deepEqual(list.map((d) => `${d.kind} ${d.name}`.trim()), ["group wiped", "rect wiped", "end", "group cut", "rect inside", "end", "rect slanted"]);
    assert.deepEqual(list[0].effects.map((e) => e.$type), ["inkLinearWipeEffect"]);
    assert.deepEqual([list[3].mask.name, list[3].mask.opacity, list[3].effects], ["mask", 1, []]);
    near(list[6].m, [2, 0, 0.5, 1, 5, 0], "scaled first, then slanted");
    // Only for the ads: the other editors get what they got before.
    assert.deepEqual(inkDrawables(new InkHandles(undefined), root, { partSize: () => undefined }).map((d) => d.kind), ["rect", "mask", "rect", "rect"]);
  });

  await check("ads: the game's list and an ad's file are read once and kept", async () => {
    const { adName, gameAds, readAdFile } = require("../dist/adRead.js");
    assert.deepEqual(["Adverts.Us_Cracks", "VendingAd.budget_arms2"].map(adName), ["Us Cracks", "Budget Arms 2"]);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "redcode-ads-")), asks = [];
    const tables = {
      Advertisement: [{ path: "Adverts.b_ad", flats: { resource: "ads\\b.inkwidget", definitions: ["Adverts.b9", "Adverts.b16"] } }, { path: "Adverts.none", flats: { resource: "ads\\n.inkwidget", definitions: ["Adverts.gone"] } }, { path: "Adverts.A_ad", flats: { resource: "ads\\a.inkwidget", definitions: ["Adverts.b16"] } }],
      AdvertisementFormatDef: [{ path: "Adverts.b9", flats: { format: "Format_9x16", libraryName: "tall" } }, { path: "Adverts.b16", flats: { format: "Format_16x9", libraryName: "wide" } }],
      AdvertisementGroup: [{ path: "Adverts.g", flats: { advertisements: ["Adverts.b_ad", "Adverts.b_ad"] } }],
    };
    const color = (n) => ({ $type: "HDRColor", Red: n, Green: 0, Blue: 0, Alpha: 1 });
    const top = { HandleId: "1", Data: { $type: "inkCanvasWidget", name: { $value: "Root" }, visible: 1, opacity: 1, state: { $value: "Default" }, userData: [{ HandleId: "2", Data: { $type: "inkUserData" } }], effects: [], logicController: { HandleId: "3", Data: { $type: "inkAnimatedAdvertController", animName: { $value: "go" } } }, children: { HandleId: "4", Data: { $type: "inkMultiChildren", children: [{ HandleId: "5", Data: { $type: "inkRectangleWidget", name: { $value: "bar" }, tintColor: color(1), effects: [{ HandleId: "6", Data: { $type: "inkGlitchEffect", effectName: { $value: "G" }, isEnabled: 1 } }] } }] } } } };
    const files = {
      "ads\\b.inkwidget": { animationLibraryResRef: { DepotPath: { $value: "ads\\b.inkanim" } }, libraryItems: [{ name: { $value: "wide" }, packageData: { Data: { Chunks: [{ rootWidget: top }] } } }] },
      "ads\\b.inkanim": { sequences: [{ HandleId: "1", Data: { name: { $value: "go" }, targets: [{ HandleId: "2", Data: { path: [0] } }], definitions: [{ HandleId: "3", Data: { events: [{ HandleId: "4", Data: { $type: "inkanimAdvertPauseEvent", startTime: 2.5 } }], interpolators: [{ HandleId: "5", Data: { $type: "inkanimColorInterpolator", startDelay: 1, duration: 2, interpolationMode: "EasyIn", interpolationType: "Linear", startValue: color(0), endValue: color(1) } }, { HandleId: "6", Data: { $type: "inkanimEffectInterpolator", duration: 1, interpolationMode: "EasyIn", interpolationType: "Linear", effectType: "Glitch", effectName: { $value: "G" }, paramName: { $value: "intensity" }, startValue: 1, endValue: 0 } }] } }] } }] },
    };
    const call = async (method, p) => {
      asks.push(method);
      if (method === "tweakdb.records") return { items: tables[p.type].slice(p.offset), total: tables[p.type].length };
      return { json: JSON.stringify({ Data: { RootChunk: files[p.path] } }) };
    };
    try {
      const ads = await gameAds(call, dir);
      assert.deepEqual(ads.map((a) => [a.id, a.lists, a.shapes.map((s) => s.item)]), [["Adverts.A_ad", 0, ["wide"]], ["Adverts.b_ad", 1, ["wide", "tall"]]]);
      const file = await readAdFile(call, dir, "ads\\b.inkwidget"), n = asks.length;
      const { root, plays } = file.items.wide;
      assert.equal(plays, "go");
      assert.deepEqual([root.name, root.userData, root.children.children[0].name, root.children.children[0].effects], ["Root", undefined, "bar", [{ effectName: "G", isEnabled: 1, $type: "inkGlitchEffect" }]]);
      assert.equal(file.sequences[0].still, 2.5);
      const [step, glitch] = file.sequences[0].targets[0].steps;
      assert.deepEqual([step.what, step.from, step.to, step.start, step.duration], ["Color", [0, 0, 0, 1], [1, 0, 0, 1], 1, 2]);
      assert.deepEqual([glitch.what, glitch.effect, glitch.name, glitch.param, glitch.start], ["Effect", "Glitch", "G", "intensity", 0]);
      assert.deepEqual(await gameAds(call, dir), ads);
      assert.deepEqual(await readAdFile(call, dir, "ads\\b.inkwidget"), JSON.parse(JSON.stringify(file)));
      assert.equal(asks.length, n, "the second time asks REDbridge nothing");
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
}

{
  const ads = require("../dist/ads.js"), ink = require("../dist/inkWrite.js");
  // The game's easings, written apart from the editor's.
  const curve = {
    "EasyIn Linear": (t) => t,
    "EasyInOut Sinusoidal": (t) => 0.5 - 0.5 * Math.cos(Math.PI * t),
    "EasyIn Quadratic": (t) => t ** 2,
    "EasyOut Quadratic": (t) => 1 - (1 - t) ** 2,
    "EasyOut Back": (t) => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2,
  };
  /** What the game shows of one value at a moment: the step that runs then, or the last one that ran. */
  const played = (steps, t) => {
    const s = steps.filter((x) => x.start <= t + 1e-9).pop();
    const f = curve[`${s.mode} ${s.curve}`];
    assert.ok(f, `an easing with no check: ${s.mode} ${s.curve}`);
    const e = f(Math.min(1, (t - s.start) / s.duration)), a = [s.from].flat(), b = [s.to].flat();
    return a.map((n, i) => n + (b[i] - n) * e);
  };
  const near = (a, b, why, by = 5e-3) => a.forEach((n, i) => assert.ok(Math.abs(n - b[i]) < by, `${why}: ${a} for ${b}`));
  let seed = 7;
  const random = (a = 0, b = 1) => a + (b - a) * ((seed = (seed * 48271) % 2147483647) / 2147483647);
  const base = { color: [0.2, 0.6, 1], opacity: 1, start: 0, end: 10, fadeIn: 0, fadeOut: 0, clips: [] };
  const adOf = (layers, more = {}) => ({ version: 1, name: "a", length: 10, loop: 1, shape: "16x9", shapes: ["16x9"], background: [0, 0, 0], light: [1, 1, 1], layers, ...more });
  const box = (more) => ({ id: "b", name: "b", kind: "box", place: { x: 300, y: 200, w: 200, h: 100, turn: 0 }, ...base, ...more });
  const pictures = { atlas: "a.inkatlas", part: (f) => f };

  await check("ads: the steps written for the game show at every moment what the editor's picture shows", () => {
    const kinds = { slide: 2, fade: 1, grow: 2, turn: 1, slant: 2, color: 3, wipe: 1, glitch: 1, light: 1, blur: 1 };
    const eases = ["smooth", "linear", "in", "out", "overshoot", "hold"];
    for (let round = 0; round < 60; round++) {
      const clips = [];
      for (const [kind, n] of Object.entries(kinds)) {
        for (let i = 0; i < 3; i++) {
          if (random() < 0.4) continue;
          const start = random(0, 9), value = () => (n === 1 ? random() : Array.from({ length: n }, () => random()));
          clips.push({ id: `${kind}${i}`, kind, start, end: start + random(0.2, 4), to: value(), ease: eases[Math.floor(random(0, 6))], angle: 30, ...(random() < 0.3 ? { from: value() } : {}) });
        }
      }
      const start = random(0, 3), layer = box({ clips, start, end: random(start + 1, 10), fadeIn: random(0, 1), fadeOut: random(0, 1), opacity: random(0.3, 1) });
      const ad = adOf([layer], { loop: round % 3 ? 1 : 0 }), shape = ads.AdShapes[round % ads.AdShapes.length].id, [w, h] = ads.shapeSize(shape);
      const { item, sequence } = ads.adShape(ad, "x", shape, pictures), steps = sequence.targets[0]?.steps ?? [];
      const by = {};
      for (const s of steps) (by[s.what === "Effect" ? s.effect : s.what] ??= []).push(s);
      for (const [what, list] of Object.entries(by)) {
        near([list[0].start, list.at(-1).start + list.at(-1).duration], [0, 10], `${what} runs from the start to the end`);
        for (let i = 1; i < list.length; i++) near([list[i].start], [list[i - 1].start + list[i - 1].duration], `${what} has no gap`);
      }
      const turn = ads.placeIn(ad, layer, shape).turn, node = item.children[0];
      // A hold turns over in the last hundredth of a second, and a cut lies on a step's edge: look beside both.
      const edges = steps.flatMap((s) => [s.start, s.start + s.duration]);
      for (let t = 0.003; t < 10; t += 0.057) {
        if (edges.some((e) => Math.abs(e - t) < 0.011)) continue;
        const at = ads.layerAt(ad, layer, shape, t), why = `round ${round}, ${t.toFixed(3)} s`;
        const see = (what, still) => (by[what] ? played(by[what], t) : still);
        // A clip cut short is written as short straight pieces, so it may be a hair off.
        near(see("Translation", [0, 0]), [at.dx, at.dy], `${why} slide`, 5);
        near(see("Scale", [1, 1]), at.scale, `${why} grow`);
        near(see("Rotation", [turn]), [turn + at.turn], `${why} turn`);
        near(see("Shear", [0, 0]), at.slant, `${why} slant`);
        near(see("Color", node.tint), at.color, `${why} color`);
        near(see("Transparency", [node.opacity]), [at.opacity], `${why} fade`, 0.01);
        near(see("Glitch", [0]), [at.glitch], `${why} glitch`);
        near(see("BoxBlur", [0]), [at.blur], `${why} blur`);
        if (at.wipe) near(see("LinearWipe"), [1 - at.wipe.amount], `${why} wipe`);
        if (at.light) near(see("LightSweep"), [at.light.amount], `${why} light`);
      }
    }
  });

  await check("ads: a clip starts from the value at that moment, one with a start of its own waits there, and the end leads back", () => {
    const x = (clips, t, more) => ads.layerAt(adOf([box({ clips })], more), box({ clips }), "16x9", t).turn;
    const two = [{ id: "1", kind: "turn", start: 0, end: 4, to: 100, ease: "linear" }, { id: "2", kind: "turn", start: 2, end: 4, to: 0, ease: "linear" }];
    near([x(two, 1), x(two, 2), x(two, 3), x(two, 8)], [25, 50, 25, 0], "the second starts from 50");
    const waits = [{ id: "1", kind: "turn", start: 3, end: 5, to: 90, from: -90, ease: "linear" }];
    near([x(waits, 0), x(waits, 4), x(waits, 8), x(waits, 9.5), x(waits, 9.9999)], [-90, 0, 90, 0, -90], "waits, turns, stays, leads back");
    near([x(waits, 9.9, { loop: 0 })], [90], "with a cut it stays to the end");
  });

  await check("ads: in another shape a background covers the screen, a picture keeps its form, and nothing leaves it", () => {
    for (const { id } of ads.AdShapes) {
      const [w, h] = ads.shapeSize(id);
      const full = box({ place: { x: 512, y: 288, w: 1024, h: 576, turn: 0 } }), ad = adOf([full]);
      near(Object.values(ads.placeIn(ad, full, id)), [w / 2, h / 2, w, h, 0], `${id}: the box covers it`, 0.6);
      const pic = ads.placeIn(ad, { ...full, kind: "picture", file: "f" }, id);
      assert.ok(pic.w >= w - 1 && pic.h >= h - 1 && Math.abs(pic.w / pic.h - 1024 / 576) < 1e-3, `${id}: the picture`);
      for (const [px, py] of [[110, 60], [900, 500], [512, 288]]) {
        const p = ads.placeIn(ad, box({ place: { x: px, y: py, w: 200, h: 100, turn: 0 } }), id);
        assert.ok(p.x - p.w / 2 >= -0.01 && p.x + p.w / 2 <= w + 0.01 && p.y - p.h / 2 >= -0.01 && p.y + p.h / 2 <= h + 0.01, `${id}: ${JSON.stringify(p)}`);
      }
      const band = ads.placeIn(ad, box({ place: { x: 512, y: 500, w: 1024, h: 80, turn: 0 } }), id), post = ads.placeIn(ad, box({ place: { x: 100, y: 288, w: 90, h: 576, turn: 0 } }), id);
      near([band.x, band.w, post.y, post.h], [w / 2, w, h / 2, h], `${id}: a band reaches both edges`, 0.01);
      assert.ok(band.h <= 80.01 && band.y + band.h / 2 <= h && band.h > 20 && post.w > 20 && post.x > 0, `${id}: and no more than that changes`);
      const own = { x: 1, y: 2, w: 3, h: 4, turn: 5 };
      assert.equal(ads.placeIn(ad, box({ places: { [id]: own } }), id), own, "placed by hand");
    }
  });

  await check("ads: a text larger than a shape is named with that shape, turned ones by the room they take", () => {
    const text = (w, more) => box({ kind: "text", place: { x: 512, y: 288, w, h: 60, turn: 0 }, ...more }), of = (l) => ads.tooLargeIn(adOf([l], { shapes: ["16x9", "9x16", "1x1"] }), l);
    assert.deepEqual(of(text(1000)), [], "it is made to fit the others");
    assert.deepEqual(of(text(1100)), ["16x9"], "only in its own shape");
    const [w] = ads.shapeSize("9x16"), hand = { "9x16": { x: w / 2, y: 100, w: w + 40, h: 40, turn: 0 } };
    assert.deepEqual(of(text(500, { places: hand })), ["9x16"], "placed by hand");
    assert.deepEqual(of(text(500, { places: hand, not: ["9x16"] })), [], "not shown there");
    assert.deepEqual(of(text(700, { place: { x: 512, y: 288, w: 700, h: 60, turn: 90 } })), ["16x9"], "upright it is taller than the screen");
  });

  await check("ads: the game's files name each layer by its place in the list, twice alike, and leave out what is not shown", () => {
    const ad = adOf([box({ id: "gone", hidden: true }), box({ name: "one", start: 1, clips: [{ id: "c", kind: "color", start: 1, end: 2, to: [1, 0, 0], ease: "smooth" }] }), { ...box({ name: "g", clips: [{ id: "c", kind: "color", start: 1, end: 2, to: [1, 0, 0], ease: "smooth" }] }), kind: "gradient", to: [0, 0, 0], angle: 90 }, box({ name: "not here", not: ["16x9"] })]);
    const { item, sequence } = ads.adShape(ad, "x", "16x9", pictures);
    assert.deepEqual(item.children.map((c) => c.name), ["one", "g", "background"]);
    assert.deepEqual(sequence.targets.map((t) => t.path), [[0], [2]], "a gradient's two colors stay as they are");
    const file = JSON.parse(ink.widgetLibrary({ items: [item], animations: "a.inkanim", atlases: ["a.inkatlas"] })).Data.RootChunk;
    const [, made] = file.libraryItems, plain = made.package.Data.File.RootChunk.rootWidget, full = made.packageData.Data.Chunks[0].rootWidget;
    const names = (r) => r.Data.children.Data.children.map((c) => [c.Data.name.$value, c.Data.parentWidget.HandleRefId === r.HandleId]);
    assert.deepEqual(names(plain), [["one", true], ["g", true], ["background", true]]);
    assert.deepEqual(names(full), names(plain));
    const ids = JSON.stringify(file).match(/"HandleId":"(\d+)"/g);
    assert.equal(new Set(ids).size, ids.length, "every handle has a number of its own");
    const tweak = ads.adTweak({ id: "mine", library: "m\\a.inkwidget", shapes: ["16x9", "3_3x1"], groups: ["Adverts.Kabuki"] });
    assert.match(tweak, /Adverts\.mine_3_3x1:\n  \$type: gamedataAdvertisementFormatDef_Record\n  format: Format_3_3x1\n  libraryName: mine_3_3x1/);
    assert.match(tweak, /Adverts\.Kabuki\.advertisements:\n  - !append Adverts\.mine\n/);
  });

  const su = require("../dist/startup.js"), { binkInfo, forGame } = require("../dist/bink.js");
  // The game's two files in small: a skip line and a video in one item, and its four animations.
  const gameFiles = () => {
    const video = (length) => [{ path: [1], steps: [{ what: "Video", start: 0, duration: length, mode: "EasyIn", curve: "Linear" }] }];
    const anim = JSON.parse(ink.animLibrary([{ name: "logo_train", targets: video(12) }, { name: "game_intro", targets: video(56) }, { name: "logo_train_long", targets: video(15) }, { name: "after_skip_pressed", targets: [{ path: [0], steps: [] }] }, { name: "loc_message", targets: video(9) }]));
    // The game's own trailer has a target that points at nothing.
    anim.Data.RootChunk.sequences[1].Data.targets.push({ HandleRefId: "-1" });
    const lib = JSON.parse(ink.widgetLibrary({ items: [], atlases: [] }));
    const box = { x: 0, y: 0, w: 10, h: 10 };
    ink.insertFront(lib, 0, { ...box, kind: "video", name: "VideoPlayer", video: "game.bk2", loop: false }, []);
    ink.insertFront(lib, 0, { ...box, kind: "rectangle", name: "skip" }, []);
    return { widget: JSON.stringify(lib), anim: JSON.stringify(anim) };
  };
  const seq = (json, name) => {
    const s = JSON.parse(json).Data.RootChunk.sequences.find((x) => x.Data.name.$value === name).Data;
    return s.definitions.map((d, i) => ({ path: s.targets[i].Data?.path, steps: d.Data.interpolators.map((x) => [x.Data.$type.replace(/^inkanim|Interpolator$/g, ""), x.Data.startDelay, x.Data.duration, x.Data.startValue]) }));
  };
  const games = (skip = {}) => su.StartParts.map((p) => ({ kind: "game", part: p.id, skip: skip[p.id] ?? true }));
  const vid = (id, length) => ({ kind: "video", id, name: id, video: `m\\${id}.bk2`, length });

  await check("startup: a list with only the game's parts empties the skipped ones and leaves the screen's file alone", () => {
    const made = su.startFiles(games({ warning: false }), gameFiles());
    assert.equal(made.widget, undefined);
    for (const n of ["logo_train", "logo_train_long", "game_intro"]) assert.deepEqual(seq(made.anim, n), [], n);
    assert.deepEqual(seq(made.anim, "loc_message"), [{ path: [1], steps: [["Video", 0, 9, 0]] }], "the warning plays as it did");
    assert.equal(JSON.parse(made.anim).Data.RootChunk.sequences.length, 5);
  });

  await check("startup: a video of another form than the screen's is shown whole and in the middle, one of its own form fills it", () => {
    const of = (w, h) => {
      const made = su.startFiles([{ ...vid("a", 4), ...(w ? { w, h } : {}) }, ...games()], gameFiles());
      const d = JSON.parse(made.widget).Data.RootChunk.libraryItems[0].package.Data.File.RootChunk.rootWidget.Data.children.Data.children[0].Data.children.Data.children[0].Data;
      return [d.size.X, d.size.Y, d.layout.margin.left, d.layout.margin.top];
    };
    for (const s of [[], [1920, 1080], [1366, 768]]) assert.deepEqual(of(...s), of(), String(s));
    const [full, wide, tall] = [of(), of(2560, 1080), of(1080, 1920)];
    assert.deepEqual([full.slice(0, 2), wide.slice(0, 2), tall.slice(0, 2)], [[3840, 2160], [3840, 1620], [1215, 2160]]);
    assert.deepEqual([wide[3] - full[3], tall[2] - full[2]], [270, 1312.5]);
  });

  await check("startup: a clip before the logos moves them later, one after them waits, and both show only then", () => {
    const rows = [vid("a", 4), ...games({ logos: false }).slice(0, 1), vid("b", 3), ...games().slice(1)];
    const made = su.startFiles(rows, gameFiles());
    assert.deepEqual(seq(made.anim, "logo_train"), [
      { path: [2], steps: [["Video", 4, 12, 0]] },
      { path: [0, 0], steps: [["Transparency", 0, 4, 1], ["Transparency", 4, 15, 0], ["Video", 0, 4, 0]] },
      { path: [0, 1], steps: [["Transparency", 0, 16, 0], ["Transparency", 16, 3, 1], ["Video", 16, 3, 0]] },
    ]);
    assert.deepEqual(seq(made.anim, "logo_train_long").map((t) => t.steps[0]), [["Video", 4, 15, 0], ["Transparency", 0, 4, 1], ["Transparency", 0, 19, 0]], "the long logos have the same clips at their own times");
    assert.deepEqual(seq(made.anim, "after_skip_pressed")[0].path, [1], "the skip line has moved on by one");
    const root = JSON.parse(made.widget).Data.RootChunk;
    for (const top of [root.libraryItems[0].package.Data.File.RootChunk.rootWidget, root.libraryItems[0].packageData.Data.Chunks[0].rootWidget]) {
      const kids = top.Data.children.Data.children;
      assert.deepEqual(kids.map((c) => c.Data.name.$value), ["edge_start", "skip", "VideoPlayer"]);
      assert.equal(kids[0].Data.parentWidget.HandleRefId, top.HandleId);
      assert.deepEqual(kids[0].Data.children.Data.children.map((c) => [c.Data.name.$value, c.Data.opacity, c.Data.videoResource.DepotPath.$value]), [["a", 1, "m\\a.bk2"], ["b", 0, "m\\b.bk2"]]);
    }
    for (const json of [made.widget, made.anim]) {
      const ids = json.match(/"HandleId":"(\d+)"/g);
      assert.equal(new Set(ids).size, ids.length, "every handle has a number of its own");
    }
    assert.deepEqual(root.externalDependenciesForInternalItems.map((r) => r.DepotPath.$value), ["m\\a.bk2", "m\\b.bk2"]);
  });

  await check("startup: a card's moves play at its own time and in the screen's size, and clips keep to the part they stand behind", () => {
    const card = adOf([box({ end: 5, clips: [{ id: "s", kind: "slide", start: 1, end: 3, to: [0.5, 0], ease: "linear" }] })], { length: 5 });
    const rows = [...games().slice(0, 2), { kind: "card", id: "notice", name: "Notice", card, pictures }, { ...vid("off", 9), off: true }, ...games().slice(2)];
    assert.deepEqual(su.startPlan(rows).map((p) => [p.part, p.before.length, p.after.map((r) => r.id)]), [["logos", 0, []], ["warning", 0, ["notice"]], ["trailer", 0, []]]);
    const made = su.startFiles([vid("x", 2), ...rows], gameFiles()), moves = seq(made.anim, "loc_message");
    assert.deepEqual(moves[0], { path: [0, 1], steps: [["Transparency", 0, 5, 1]] }, "the second box, seen from the start");
    assert.deepEqual(moves[1].steps.filter((s) => s[0] === "Translation").map((s) => s.slice(1, 3)), [[0, 1], [1, 2], [3, 2]]);
    const slide = JSON.parse(made.anim).Data.RootChunk.sequences.find((s) => s.Data.name.$value === "loc_message").Data.definitions[1].Data.interpolators.find((i) => i.Data.$type.includes("Translation") && i.Data.startDelay === 1).Data;
    assert.equal(slide.endValue.X, 1920, "half of 3840");
    // A list with a part missing or out of order is put right.
    assert.deepEqual(su.startRows([{ kind: "game", part: "trailer", skip: false }, vid("a", 1)]).map((r) => r.id ?? `${r.part} ${r.skip}`), ["a", "logos true", "warning true", "trailer false"]);
  });

  await check("startup: a Bink video's length and size, and the letter the game wants", () => {
    const h = Buffer.alloc(44);
    h.write("KB2n", 0, "latin1");
    [[8, 150], [20, 1920], [24, 1080], [28, 30], [32, 1], [40, 1]].forEach(([at, n]) => h.writeUInt32LE(n, at));
    assert.deepEqual(binkInfo(h), { version: "KB2n", width: 1920, height: 1080, frames: 150, fps: 30, length: 5, sounds: 1 });
    assert.equal(binkInfo(forGame(h)).version, "KB2j");
    assert.equal(binkInfo(Buffer.from("\0\0\0\x18ftypmp42".padEnd(60, " "), "latin1")), undefined, "an MP4 is none");
  });

  await check("theme: a font file goes into the game's wrapper byte for byte", () => {
    const font = Buffer.from([0, 1, 0, 0, 200, 255]);
    assert.deepEqual(Buffer.from(JSON.parse(ink.fontFile(font.toString("base64"))).Data.RootChunk.fontBuffer.Bytes, "base64"), font);
  });

  await check("startup editor: Apply writes the start into the project, and Back takes only its own files out", async () => {
    const sp = require("../dist/startupProject.js"), dir = path.join(tmp, "startproject"), at = (...p) => path.join(dir, "source", ...p);
    fs.mkdirSync(at("archive"), { recursive: true });
    const game = gameFiles(), bridge = { toJson: async (p) => ({ json: p === sp.StartWidget ? game.widget : game.anim }), fromJson: async (f, { json }) => fs.writeFileSync(f, json) };
    // A Bink video of 90 frames at 30, with a later letter than the game's.
    const head = Buffer.alloc(200, 7);
    head.write("KB2n");
    for (const [o, n] of [[8, 90], [20, 1920], [24, 1080], [28, 30], [32, 1], [40, 0]]) head.writeUInt32LE(n, o);
    fs.writeFileSync(path.join(tmp, "Our Team!.bk2"), head);
    let setup = sp.readSetup(dir);
    assert.deepEqual(setup.rows.map((r) => [r.part, r.skip]), [["logos", true], ["warning", true], ["trailer", true]], "a new list skips all");
    const row = await sp.addVideo(dir, setup, path.join(tmp, "Our Team!.bk2"));
    assert.deepEqual(row, { kind: "video", id: "our_team", name: "Our Team!", length: 3, w: 1920, h: 1080 });
    assert.equal(fs.readFileSync(at("raw", "startup", "our_team.bk2")).subarray(0, 8).toString("latin1"), "KB2j\x07\x07\x07\x07", "only the letter changes");
    assert.equal(fs.readFileSync(path.join(tmp, "Our Team!.bk2")).subarray(0, 4).toString(), "KB2n", "the modder's own file stays as it is");
    assert.equal(sp.newId([row], "Our team"), "our_team_2");
    await assert.rejects(sp.addVideo(dir, { rows: [] }, path.join(import.meta.dirname, "unit.mjs")), /neither a Bink video/);
    setup = { ...setup, rows: [row, ...setup.rows] };
    sp.writeSetup(dir, setup);
    assert.deepEqual(sp.readSetup(dir), setup, "the list comes back as it was kept");
    setup = await sp.applyStartup({ bridge }, dir, "My Mod", setup);
    assert.deepEqual(setup.made.map((m) => m.path), ["my_mod\\startup\\our_team.bk2", sp.StartWidget, sp.StartAnim]);
    assert.ok(fs.readFileSync(at("archive", ...sp.StartWidget.split("\\")), "utf8").includes("my_mod\\\\startup\\\\our_team.bk2"));
    assert.deepEqual(sp.foreign(dir, "My Mod", setup), []);
    assert.equal(setup.applied, sp.listKey(setup));
    // Without the video the screen's file is not needed any more, and neither is the video in the archive.
    setup = await sp.applyStartup({ bridge }, dir, "My Mod", { ...setup, rows: setup.rows.map((r) => (r.kind === "video" ? { ...r, off: true } : r)) });
    assert.deepEqual(setup.made.map((m) => m.path), [sp.StartAnim]);
    assert.ok(!fs.existsSync(at("archive", ...sp.StartWidget.split("\\"))) && !fs.existsSync(at("archive", "my_mod", "startup", "our_team.bk2")));
    assert.ok(!fs.existsSync(at("archive", "my_mod")) && fs.existsSync(at("archive", "base")), "its empty folders go with it, and no other");
    assert.ok(fs.existsSync(at("raw", "startup", "our_team.bk2")), "the modder's video stays in raw");
    // A file somebody changed since is named, and Back leaves it.
    fs.appendFileSync(at("archive", ...sp.StartAnim.split("\\")), " ");
    assert.deepEqual(sp.foreign(dir, "My Mod", setup), [sp.StartAnim]);
    const back = await sp.backToGame(dir, "My Mod", setup);
    assert.deepEqual([back.made, back.applied, back.rows.length, fs.existsSync(at("archive", ...sp.StartAnim.split("\\")))], [[], undefined, 4, true]);
    // All played and nothing added is the game's own start: no files.
    const plain = await sp.applyStartup({ bridge }, dir, "My Mod", { version: 1, made: [], rows: sp.firstRows().map((r) => ({ ...r, skip: false })) });
    assert.deepEqual(plain.made, []);
  });

  await check("editors: what Apply wrote counts as in the project only while its files are there and the game is the one it was written for", () => {
    const { standsNow } = require("../dist/madeFiles.js"), { gameBuild } = require("../dist/exportCache.js"), dir = path.join(tmp, "stands"), game = path.join(tmp, "standsgame"), file = path.join(dir, "source", "archive", "base", "a.ink");
    const made = [{ path: "base\\a.ink", hash: "x" }];
    assert.deepEqual([standsNow(dir, true, { made }), gameBuild(game)], [{ applied: false }, undefined], "the settings came without the file");
    for (const f of [file, path.join(game, "bin", "x64", "Cyberpunk2077.exe")]) fs.mkdirSync(path.dirname(f), { recursive: true }), fs.writeFileSync(f, "12345");
    const build = gameBuild(game);
    assert.deepEqual([build, standsNow(dir, true, { made, game: build }, build), standsNow(dir, false, { made, game: build }, build), standsNow(dir, true, { made }, build), standsNow(dir, true, { made, game: build })], ["5", { applied: true }, { applied: false }, { applied: true }, { applied: true }]);
    assert.deepEqual([standsNow(dir, true, { made, game: "4" }, build), standsNow(dir, true, { made: [], game: "4" }, build)], [{ applied: false, updated: true }, { applied: true }], "the game was updated");
  });

  await check("startup editor: a song is cut to its part, its end goes over into its start as loud as the rest, and Apply lists it beside other sounds", async () => {
    const sp = require("../dist/startupProject.js"), so = require("../dist/song.js"), dir = path.join(tmp, "songproject"), at = (...p) => path.join(dir, "source", ...p);
    const rate = 1000, whole = { rate, data: Int16Array.from({ length: 12 * rate * 2 }, (_, i) => (i % 2 ? -10000 : 10000)) };
    assert.deepEqual(so.readWav(so.writeWav(whole)), whole);
    assert.throws(() => so.readWav(new Uint8Array(100)), /not a WAV/);
    const part = so.songPart(whole, { from: 2, to: 10, join: 2, strength: 0.5 }), v = (t, side = 0) => part.data[Math.round(t * rate) * 2 + side];
    assert.equal(part.data.length, 8 * rate * 2);
    assert.deepEqual([v(4), v(4, 1)], [5000, -5000]);
    assert.ok(Math.abs(v(0)) < 10 && Math.abs(v(7.999)) < 10, "it comes up from nothing and goes down to nothing");
    // The round is six seconds: what sounds at 0.7 of the next one sounds with 6.7 of this one, and together they have the same power.
    assert.equal(so.roundOf({ from: 2, to: 10, join: 2 }), 6);
    for (const t of [0.3, 0.7, 1.5]) assert.ok(Math.abs(Math.hypot(v(t), v(6 + t)) - 5000) < 15, `at ${t}`);
    assert.equal(so.songPart(whole, { from: 0, to: 12, join: 0, strength: 1 }).data[2 * 6000], 10000);

    const wav = path.join(tmp, "My Song!.mp3");
    fs.writeFileSync(wav, so.writeWav(whole));
    let setup = { ...sp.emptySetup(), rows: sp.emptySetup().rows.map((r) => ({ ...r, skip: false })) };
    const song = await sp.addSong(dir, setup, wav, async (from, to) => fs.copyFileSync(from, to));
    assert.deepEqual(song, { id: "my_song", name: "My Song!", length: 12, from: 0, to: 12, strength: 1, join: 1 });
    await assert.rejects(() => sp.addSong(dir, setup, wav, async (_, to) => fs.writeFileSync(to, so.writeWav({ rate, data: whole.data.slice(0, 2000) }))), /too short/);
    assert.deepEqual(fs.readdirSync(at("raw", "startup")), ["my_song.wav"]);
    assert.deepEqual([sp.cleanSong({ ...song, from: 11.5, to: 40, join: 9, strength: 7 }), sp.cleanSong({ ...song, id: "../x" }), sp.cleanSong({ ...song, length: 1 })], [{ ...song, from: 0, join: 4 }, undefined, undefined]);

    // Somebody else's sound in the list stays as it is, before and after.
    const other = { name: "my_gun", type: "mod_sfx_2d", file: "gun.wav", gain: 0.5, pitch: 0.1 }, info = at("resources", "info.json"), sounds = () => JSON.parse(fs.readFileSync(info, "utf8"));
    fs.mkdirSync(path.dirname(info), { recursive: true });
    fs.writeFileSync(info, JSON.stringify({ name: "kept", customSounds: [other] }));
    setup = await sp.applyStartup({}, dir, "My Mod", { ...setup, song: { ...song, from: 2, to: 10, join: 2, strength: 0.5 } });
    assert.deepEqual(setup.made.map((m) => m.path), ["my_mod_menu_music.wav", "r6\\scripts\\my_mod\\startup_music.reds"]);
    assert.deepEqual(sounds(), { name: "kept", customSounds: [other, { name: "my_mod_menu_music", type: "mod_sfx_2d", file: "my_mod_menu_music.wav", gain: 1, pitch: 0 }] });
    assert.deepEqual(so.readWav(fs.readFileSync(at("customSounds", "my_mod_menu_music.wav"))), part);
    const script = fs.readFileSync(at("resources", "r6", "scripts", "my_mod", "startup_music.reds"), "utf8");
    for (const words of ["module EdgeStartup.my_mod_music", 'n"EdgeStartup.my_mod_music.MenuSong"', 'Play(n"my_mod_menu_music")', 'Stop(n"my_mod_menu_music")', "this.After(6.0, turn)"]) assert.ok(script.includes(words), words);
    sp.writeSetup(dir, setup);
    assert.deepEqual([sp.readSetup(dir), setup.applied], [setup, sp.listKey(setup)]);
    assert.deepEqual(sp.foreign(dir, "My Mod", setup), []);
    fs.appendFileSync(at("customSounds", "my_mod_menu_music.wav"), "x");
    assert.deepEqual(sp.foreign(dir, "My Mod", setup), ["my_mod_menu_music.wav"]);
    setup = await sp.applyStartup({}, dir, "My Mod", setup);
    const back = await sp.backToGame(dir, "My Mod", setup);
    assert.deepEqual([sounds(), back.made, back.song?.id, fs.existsSync(at("customSounds", "my_mod_menu_music.wav")), fs.existsSync(at("raw", "startup", "my_song.wav"))], [{ name: "kept", customSounds: [other] }, [], "my_song", false, true]);
    // Without a song Apply takes an old one's line out too, and a list that cannot be read is not written over.
    setup = await sp.applyStartup({}, dir, "My Mod", back);
    await sp.applyStartup({}, dir, "My Mod", { version: 1, rows: setup.rows, made: setup.made });
    assert.deepEqual(sounds().customSounds, [other]);
    fs.writeFileSync(info, "{ not json");
    await assert.rejects(() => sp.applyStartup({}, dir, "My Mod", back), /info\.json, the list of the mod's sounds, cannot be read/);
    assert.equal(fs.readFileSync(info, "utf8"), "{ not json");
  });
  await check("startup editor: an MP4 is read, waits for its Bink video, and is made one by the modder's RAD Video Tools", async () => {
    const sp = require("../dist/startupProject.js"), { mp4Info } = require("../dist/mp4.js"), { findRad, toBink } = require("../dist/rad.js");
    const box = (type, ...parts) => {
      const d = Buffer.concat(parts), h = Buffer.alloc(8);
      h.writeUInt32BE(d.length + 8), h.write(type, 4, "latin1");
      return Buffer.concat([h, d]);
    };
    const put = (size, ...at) => at.reduce((b, [o, v, w = 4]) => (typeof v === "string" ? b.write(v, o, "latin1") : w === 2 ? b.writeUInt16BE(v, o) : b.writeUInt32BE(v, o), b), Buffer.alloc(size));
    const trak = (kind, entry) => box("trak", box("mdia", box("hdlr", put(24, [8, kind])), box("minf", box("stbl", box("stsd", put(8, [4, 1]), entry)))));
    const moov = box("moov", box("mvhd", put(100, [12, 1000], [16, 4500])), trak("soun", box("mp4a", Buffer.alloc(28))), trak("vide", box("avc1", put(70, [24, 1280, 2], [26, 720, 2]))));
    const dir = path.join(tmp, "mp4project"), at = (...p) => path.join(dir, ...p);
    fs.mkdirSync(at("source", "archive"), { recursive: true });
    fs.writeFileSync(at("Our Clip.mp4"), Buffer.concat([box("ftyp", Buffer.from("isom")), box("mdat", Buffer.alloc(300)), moov]));
    assert.deepEqual(await mp4Info(at("Our Clip.mp4")), { length: 4.5, width: 1280, height: 720, codec: "avc1" });
    for (const [name, bytes] of [["cut", fs.readFileSync(at("Our Clip.mp4")).subarray(0, 420)], ["other", Buffer.from("RIFF    WAVE and more")], ["empty", Buffer.alloc(0)], ["sound", Buffer.concat([box("ftyp", Buffer.from("M4A ")), box("moov", box("mvhd", put(100, [12, 1000], [16, 4500])), trak("soun", box("mp4a", Buffer.alloc(28))))])]]) {
      fs.writeFileSync(at(name), bytes);
      assert.equal(await mp4Info(at(name)), undefined, name);
    }
    const row = await sp.addVideo(dir, sp.emptySetup(), at("Our Clip.mp4"));
    assert.deepEqual(row, { kind: "video", id: "our_clip", name: "Our Clip", length: 4.5, mp4: true, w: 1280, h: 720 });
    assert.deepEqual(sp.cleanRows([row]).find((r) => r.kind === "video"), row);
    assert.equal((await sp.addVideo(dir, sp.emptySetup(), at("Our Clip.mp4"))).id, "our_clip_2", "a removed row's file is not written over: Undo may bring it back");
    assert.deepEqual(sp.toConvert(dir, [row]), [row]);
    assert.deepEqual(sp.toConvert(dir, [{ ...row, off: true }]), []);
    const game = gameFiles(), bridge = { toJson: async (p) => ({ json: p === sp.StartWidget ? game.widget : game.anim }), fromJson: async (f, { json }) => fs.writeFileSync(f, json) };
    await assert.rejects(sp.applyStartup({ bridge }, dir, "My Mod", { version: 1, made: [], rows: [row, ...sp.firstRows()] }), /not in the project/);

    // Tools of our own in place of RAD's: Node itself takes "bink2c" for the script to run.
    const work = at("tools"), cwd = process.cwd(), exe = process.execPath, to = sp.videoFile(dir, "our_clip"), from = sp.mp4File(dir, "our_clip");
    fs.mkdirSync(work);
    const tool = (body) => fs.writeFileSync(path.join(work, "bink2c"), `const fs=require("fs"),[from,to,o]=process.argv.slice(2);if(o!=="/O")process.exit(8005);const h=Buffer.alloc(200,7);h.write("KB2n");for(const [a,n] of [[4,192],[8,135],[20,1280],[24,720],[28,30],[32,1],[40,1]])h.writeUInt32LE(n,a);${body}`);
    process.chdir(work);
    try {
      // It stays open when it is done, as RAD's does, and writes its file in two goes.
      tool("fs.writeFileSync(to,h.subarray(0,90));setTimeout(()=>fs.writeFileSync(to,h),600);setInterval(()=>{},1000)");
      await toBink({ exe, from, to });
      const made = fs.readFileSync(to);
      assert.deepEqual([made.length, made.toString("latin1", 0, 4)], [200, "KB2j"]);
      assert.deepEqual(sp.toConvert(dir, [row]), [], "made once");
      fs.utimesSync(from, new Date(), new Date(Date.now() + 60000));
      assert.deepEqual(sp.toConvert(dir, [row]), [row], "and again when the MP4 is newer");
      tool("process.exit(8002)");
      await assert.rejects(toBink({ exe, from, to }), /our_clip\.mp4: they cannot read this video/);
      // The real one works in a file of its own beside it.
      tool("fs.openSync(to+'.tmp','w');setInterval(()=>{},1000)");
      await assert.rejects(toBink({ exe, from, to, patience: 0.5 }), /nothing for 0\.5 seconds/);
      const stop = new AbortController();
      setTimeout(() => stop.abort(), 300);
      await assert.rejects(toBink({ exe, from, to, stop: stop.signal }), /Stopped/);
      assert.deepEqual(fs.readFileSync(to), made, "the video that was there stays when a new one fails");
      assert.ok(!fs.readdirSync(path.dirname(to)).some((f) => f.includes("making")), "nothing half made is left");
      await assert.rejects(toBink({ exe: path.join(work, "none.exe"), from, to }), /did not start/);
    } finally {
      process.chdir(cwd);
    }
    const done = await sp.applyStartup({ bridge }, dir, "My Mod", { version: 1, made: [], rows: [row, ...sp.firstRows()] });
    assert.equal(done.made[0].path, "my_mod\\startup\\our_clip.bk2");
    fs.mkdirSync(path.join(work, "RADVideo"));
    fs.writeFileSync(path.join(work, "RADVideo", "radvideo64.exe"), "");
    const found = path.join(work, "RADVideo", "radvideo64.exe"), env = { "ProgramFiles(x86)": work };
    assert.deepEqual([findRad(undefined, env), findRad(path.join(work, "RADVideo"), {}), findRad(found, {}), findRad(path.join(work, "RADVideo", "other.exe"), {}), findRad(undefined, {})], [found, found, found, undefined, undefined]);
  });

  await check("a game file opens on REDbridge once for all who ask, and closes when its tab went first", async () => {
    const { OneOpening } = require("../dist/oneOpening.js");
    const open = new Set();
    let n = 0;
    const bridge = { closeDocument: async (doc) => void open.delete(doc) };
    const asks = () => new Promise((r) => setTimeout(() => (open.add(`d${++n}`), r({ doc: `d${n}` })), 20));
    const one = new OneOpening(), taken = [];
    const ready = async (i) => (await new Promise((r) => setTimeout(r, 5)), void taken.push(i.doc));
    const both = await Promise.all([one.run(bridge, asks, ready), one.under(bridge), one.run(bridge, asks, ready)]);
    assert.deepEqual([both.map((i) => i.doc), taken, [...open]], [["d1", "d1", "d1"], ["d1"], ["d1"]]);
    assert.equal(one.under(bridge), undefined);
    await assert.rejects(one.run(bridge, async () => { throw new Error("no"); }, ready), /no/);
    assert.equal((await one.run(bridge, asks, ready)).doc, "d2", "a failed opening does not stand in the way");
    const late = one.run(bridge, asks, ready);
    one.close();
    await assert.rejects(late, /closed/);
    assert.deepEqual([...open], ["d1", "d2"], "the one that came too late is closed again");
    await assert.rejects(one.run(bridge, asks, ready), /closed/);
    assert.equal(n, 3, "and nothing opens after the tab is gone");
  });

  await check("theme editor: a gradient, the game's lines, a picture and the edges are painted where they belong", () => {
    const bd = require("../dist/backdrop.js");
    const solid = (w, h, c) => ({ width: w, height: h, data: Uint8Array.from({ length: w * h * 4 }, (_, i) => c[i % 4]) });
    const at = (p, x, y) => [...p.data.subarray((y * p.width + x) * 4, (y * p.width + x) * 4 + 4)];
    const near = (a, b, by, why) => assert.ok(a.every((n, i) => Math.abs(n - b[i]) <= by), `${why}: ${a} for ${b}`);
    const flat = { ...bd.gameBackdrop(), kind: "gradient", lines: 0, stops: [{ at: 0, color: [1, 0, 0] }, { at: 1, color: [0, 0, 1] }], from: [0, 0.5], to: [1, 0.5] };
    const p = bd.paintBackdrop(flat, 160, 90);
    // The first pixel's middle is a little way along already.
    near(at(p, 0, 45), [255, 0, 0, 255], 8, "starts red");
    near(at(p, 159, 5), [0, 0, 255, 255], 8, "ends blue, on every row");
    const round = bd.paintBackdrop({ ...flat, shape: "round", from: [0.5, 0.5], to: [0.5, 1] }, 160, 90);
    near(at(round, 80 + 30, 45), at(round, 80, 45 + 30), 12, "a round one is round on a wide frame");
    near(at(round, 2, 45), [0, 0, 255, 255], 3, "and the last color goes on past its edge");
    // A game picture with one light line: only the line is added, and it takes the color it lies on.
    const game = solid(160, 90, [20, 20, 20, 255]);
    for (let x = 0; x < 160; x++) game.data.set([60, 20, 20, 255], (40 * 160 + x) * 4);
    const blue = { ...flat, stops: [{ at: 0, color: [0, 0, 0.5] }, { at: 1, color: [0, 0, 0.5] }] };
    const lined = bd.paintBackdrop({ ...blue, lines: 1 }, 160, 90, { game });
    assert.ok(at(lined, 80, 40)[2] > at(lined, 80, 60)[2] + 3 && at(lined, 80, 40)[2] - at(lined, 80, 60)[2] > at(lined, 80, 40)[0]);
    near(at(lined, 80, 60), [0, 0, 128, 255], 1, "beside it nothing changes");
    // A picture half as large as the frame, darker: the gradient shows around it and through what is see-through.
    const picture = solid(32, 18, [200, 100, 50, 255]);
    picture.data[(9 * 32 + 16) * 4 + 3] = 0;
    const laid = { ...blue, kind: "picture", picture: { file: "a.png", name: "a", x: 0.5, y: 0.5, scale: 0.5, darker: 0.5, blur: 0 } };
    near(at(bd.paintBackdrop(laid, 160, 90, { picture }), 50, 30), [100, 50, 25, 255], 1, "the picture, half as light");
    near(at(bd.paintBackdrop(laid, 160, 90, { picture }), 10, 10), [0, 0, 128, 255], 1, "the gradient around it");
    assert.ok(at(bd.paintBackdrop({ ...laid, picture: { ...laid.picture, scale: 5 } }, 160, 90, { picture }), 90, 50)[2] > 60, "and through its hole");
    const edged = bd.paintBackdrop({ ...blue, edges: 1 }, 160, 90);
    assert.ok(at(edged, 0, 0)[2] < 5 && at(edged, 80, 45)[2] > 125);
    assert.deepEqual(at(bd.paintBackdrop(bd.gameBackdrop(), 160, 90, { game }), 5, 40), [60, 20, 20, 255], "the game's own stays as it is");
    assert.ok(bd.Backdrops.every((b) => bd.lightness(bd.paintBackdrop(b.backdrop, 80, 45)) < 0.12), "the ready ones are dark enough to read on");
    // A see-through white of the game's comes back from the import as it was: straightened here, multiplied there in linear light.
    const soft = solid(1, 1, [57, 57, 57, 57]), lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), dis = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
    bd.straighten(soft);
    assert.equal(Math.round(dis(lin(soft.data[0] / 255) * (57 / 255)) * 255), 57);
    const sheet = solid(10, 10, [9, 9, 9, 9]);
    bd.putInto(sheet, solid(4, 4, [200, 0, 0, 255]), 1, 1);
    assert.deepEqual([at(sheet, 0, 0)[0], at(sheet, 5, 5)[0], at(sheet, 6, 6)[0]], [200, 200, 9], "a part repeats its border by one pixel and no further");
  });

  await check("theme editor: a theme from somebody else is cleaned", () => {
    const { cleanBackdrop, gameBackdrop } = require("../dist/backdrop.js");
    assert.deepEqual(cleanBackdrop(undefined), gameBackdrop());
    const b = cleanBackdrop({ kind: "picture", picture: { file: "..\\..\\x.png" }, stops: [{ at: 5, color: [2, -1, "x"] }, { at: 0, color: [0, 0, 0] }, null], from: [NaN, 9], lines: 99, edges: "a" });
    assert.deepEqual([b.kind, b.picture, b.stops, b.from, b.lines, b.edges], ["game", undefined, [{ at: 0, color: [0, 0, 0] }, { at: 1, color: [1, 0, 0] }], [0.15, 2], 2, 0]);
    assert.equal(cleanBackdrop({ kind: "gradient", stops: Array.from({ length: 9 }, () => ({ at: 0, color: [0, 0, 0] })) }).stops.length, 5);
  });

  await check("theme editor: Apply paints the menus' background and the perk screen's copy, and Back takes them out", async () => {
    const tp = require("../dist/themeProject.js"), { Backdrops } = require("../dist/backdrop.js"), { runPaint, paintAside } = require("../dist/themePaint.js");
    const { PNG } = require("pngjs"), dir = path.join(tmp, "themeproject"), at = (...p) => path.join(dir, "source", ...p), cache = path.join(tmp, "themecache");
    fs.mkdirSync(at("archive"), { recursive: true });
    const png = (w, h, c) => {
      const p = new PNG({ width: w, height: h });
      for (let i = 0; i < p.data.length; i++) p.data[i] = c[i % 4];
      return PNG.sync.write(p);
    };
    const sheet = tp.PerkAtlas.replace(".inkatlas", ".xbm"), asked = [];
    const atlas = { Data: { RootChunk: { slots: { Elements: [{ texture: { DepotPath: { $value: sheet } }, parts: [{ partName: { $value: "vignette" } }, { partName: { $value: "Background" }, clippingRectInUVCoords: { Left: 0.0125, Top: 0.0125, Right: 0.9875, Bottom: 0.5 } }] }, { texture: { DepotPath: { $value: "0" } }, parts: [] }] } } } };
    const bridge = {
      toJson: async () => ({ json: JSON.stringify(atlas) }),
      toPng: async (p, out) => (asked.push(p), fs.writeFileSync(out, p === sheet ? png(80, 80, [7, 7, 7, 255]) : png(64, 36, [30, 10, 10, 255]))),
      imageToPng: async (f, out) => fs.writeFileSync(out, png(8, 8, [250, 250, 250, 255])),
      importFile: async (f, raw, archive, keep, template, setup) => fs.writeFileSync(path.join(archive, path.relative(raw, f).replace(/\.png$/, ".xbm")), Buffer.concat([Buffer.from(`${setup.compression}|`), fs.readFileSync(f)])),
    };
    // Smaller than the game's, so the check stays quick; the last is made in a thread of its own, as in the editor.
    let sizes = [];
    const paint = async (job) => (sizes = job.outs?.map((o) => [o.width, o.height]) ?? [], runPaint(job.outs ? { ...job, outs: job.outs.map((o) => (o.sheet ? o : { ...o, width: 64, height: 36 })) } : job));
    const t = { bridge, cache, paint };
    let theme = { ...tp.readTheme(dir), backdrop: Backdrops[0].backdrop };
    tp.writeTheme(dir, theme);
    assert.deepEqual(tp.readTheme(dir), theme, "the theme comes back as it was kept");
    theme = await tp.applyTheme(t, dir, theme);
    assert.deepEqual(theme.made.map((m) => m.path), [...tp.MenuPictures.map((m) => m.path), sheet]);
    assert.deepEqual(sizes, [[3840, 2160], [1920, 1080], [78, 39]]);
    const written = fs.readFileSync(at("archive", ...sheet.split("\\"))), made = PNG.sync.read(written.subarray(written.indexOf("|") + 1));
    assert.ok(written.subarray(0, 12).toString() === "TCM_DXTAlpha" && made.data[(20 * 80 + 5) * 4 + 2] > 20 && made.data[(60 * 80 + 40) * 4] === 7, "only the background's part of the sheet changes");
    assert.deepEqual([tp.foreignTheme(dir, theme), theme.applied === tp.themeKey(theme), fs.readdirSync(cache).filter((f) => f.startsWith("making-"))], [[], true, []]);
    // Another kind of picture is read once, and the game's own are not asked for again.
    fs.writeFileSync(path.join(tmp, "Night City.JPG"), "not really one");
    const picture = await tp.addPicture(dir, path.join(tmp, "Night City.JPG"));
    assert.deepEqual([picture, await tp.addPicture(dir, path.join(tmp, "Night City.JPG"))], [{ file: "night_city.jpg", name: "Night City.JPG" }, picture], "the same picture twice is one file");
    fs.writeFileSync(path.join(tmp, "Night City.JPG"), "another");
    assert.equal((await tp.addPicture(dir, path.join(tmp, "Night City.JPG"))).file, "night_city_2.jpg");
    await assert.rejects(tp.addPicture(dir, path.join(import.meta.dirname, "unit.mjs")), /not a picture/);
    const before = asked.length;
    theme = await tp.applyTheme(t, dir, { ...theme, backdrop: { ...theme.backdrop, kind: "picture", picture: { ...picture, x: 0.5, y: 0.5, scale: 1, darker: 0, blur: 0 } } });
    assert.equal(asked.length, before);
    // One changed since stays, and is named.
    fs.appendFileSync(at("archive", ...sheet.split("\\")), "x");
    assert.deepEqual(tp.foreignTheme(dir, theme), [sheet]);
    const back = tp.takeOutTheme(dir, theme);
    assert.deepEqual([back.made, back.backdrop.kind, fs.existsSync(at("archive", ...sheet.split("\\"))), fs.existsSync(at("archive", ...tp.MenuPictures[0].path.split("\\")))], [[], "picture", true, false]);
    await paintAside(require.resolve("../dist/themePaint.js"), { do: "shrink", from: path.join(cache, "menu_bg_texture.png"), to: path.join(cache, "small.png"), width: 16, height: 16 });
    assert.deepEqual([PNG.sync.read(fs.readFileSync(path.join(cache, "small.png"))).width, PNG.sync.read(fs.readFileSync(path.join(cache, "small.png"))).height], [16, 9]);
    await assert.rejects(paintAside(require.resolve("../dist/themePaint.js"), { do: "shrink", from: path.join(cache, "nothing.png"), to: path.join(cache, "x.png"), width: 1, height: 1 }), /nothing\.png/);
  });

  await check("theme editor: the game's colors follow the six main ones, and what is not changed stays exact", () => {
    const tc = require("../dist/themeColors.js");
    const game = [["MainColors.Red", [1.1761, 0.3809, 0.3476]], ["MainColors.ActiveRed", [1.37, 0.444, 0.405]], ["MainColors.DarkRed", [0.263, 0.086, 0.094]], ["MainColors.Blue", [0.3686, 0.9647, 1]], ["MainColors.White", [1, 1, 1]], ["MainColors.Grey", [0.626, 0.604, 0.589]], ["MainColors.CombatRed", [1, 0, 0]], ["MainColors.Fullscreen_PrimaryBackgroundDarkest", [0.05, 0.05, 0.08]], ["MainColors.ActiveYellow", [1.33, 1, 0.3]]].map(([name, value]) => ({ name, value }));
    const none = tc.paintList(game, tc.noColors());
    for (const g of game) assert.equal(none.get(g.name), g.value, "without a change every color is the game's own");
    const green = { color: [0.2, 0.9, 0.3], glow: 1 }, list = tc.paintList(game, { main: { main: green }, own: { "MainColors.Blue": { color: [1, 0, 0], glow: 2 } } });
    assert.deepEqual([list.get("MainColors.Red"), list.get("MainColors.Blue"), list.get("MainColors.White"), list.get("MainColors.CombatRed")], [[0.2, 0.9, 0.3], [2, 0, 0], [1, 1, 1], [1, 0, 0]]);
    const dark = list.get("MainColors.DarkRed"), bright = list.get("MainColors.ActiveRed");
    assert.ok(dark[1] > dark[0] && dark[1] > dark[2] && dark[1] < 0.35, "a dark red becomes a dark green");
    assert.ok(Math.max(...bright) > 1 && bright[1] > bright[0], "what glows more than its main color still does");
    const grey = tc.paintList(game, { main: { text: { color: [0.8, 0.8, 1], glow: 1 } }, own: {} }).get("MainColors.Grey");
    assert.ok(grey[2] > grey[0] && grey[2] < 0.75, "a grey takes the tint of the new white and stays darker");
    assert.deepEqual(tc.joined(tc.split([1.5, 0.75, 0])), [1.5, 0.75, 0]);
    assert.equal(tc.hardToRead(none), undefined);
    assert.match(tc.hardToRead(tc.paintList(game, { main: { second: { color: [0.1, 0.1, 0.2], glow: 1 } }, own: {} })), /^Second is hard to read/);
    assert.deepEqual([tc.colorName("MainColors.Fullscreen_SecondaryBackground1"), tc.groupOf("MainColors.CombatRed"), tc.groupOf("MiniMapStyle.RoadColor")], ["Secondary Background 1", "Enemies", "Second"]);
  });

  await check("theme editor: colors from somebody else are cleaned, and a picture gives six", () => {
    const tc = require("../dist/themeColors.js"), paint = (color, glow = 1) => ({ color, glow });
    assert.deepEqual(tc.cleanColors(null), tc.noColors());
    assert.deepEqual(tc.cleanColors({ main: { main: paint([2, -1, 0.5], 9), nothing: paint([1, 1, 1]), dark: { color: [1, 1] } }, own: { "b.b": paint([0, 0, 0], NaN), "a.a": paint([1, 1, 1, 1]), "__proto__": paint([1, 1, 1]), "..\\x": paint([1, 1, 1]) } }), { main: { main: paint([1, 0, 0.5], 2) }, own: { "a.a": paint([1, 1, 1]), "b.b": paint([0, 0, 0]) } });
    const half = (a, b) => ({ width: 20, height: 20, data: Uint8Array.from({ length: 1600 }, (_, i) => (i % 4 === 3 ? 255 : (Math.floor(i / 4) % 20 < 14 ? a : b)[i % 4])) });
    const six = tc.colorsOfPicture(half([20, 60, 200], [230, 140, 30])).main;
    assert.ok(six.main.color[2] > six.main.color[0] && six.second.color[0] > six.second.color[2] && Math.max(...six.dark.color) < 0.2);
    for (const p of [half([128, 128, 128], [0, 0, 0]), { width: 0, height: 0, data: new Uint8Array() }]) for (const c of Object.values(tc.colorsOfPicture(p).main)) assert.ok(c.color.every(Number.isFinite), "a picture without colors gives colors too");
    for (const s of tc.ColorSets) assert.deepEqual(tc.cleanColors(s.colors).main, s.colors.main);
  });

  await check("theme editor: Apply writes the game's list with the new colors, and taking them back leaves none of it", async () => {
    const tp = require("../dist/themeProject.js"), tc = require("../dist/themeColors.js"), { gameColors } = require("../dist/themeRead.js"), dir = path.join(tmp, "themecolors"), at = (...p) => path.join(dir, "source", "archive", ...p);
    fs.mkdirSync(at(), { recursive: true });
    const cname = (v) => ({ $type: "CName", $storage: "string", $value: v }), color = (name, r, g, b, a = 1) => ({ $type: "inkStyleProperty", propertyPath: cname(name), value: { $type: "HDRColor", Value: { $type: "HDRColor", Red: r, Green: g, Blue: b, Alpha: a } } });
    const game = { Data: { RootChunk: { styles: [
      { styleID: cname("MainColors"), state: cname("Default"), properties: [color("MainColors.Red", 1.17610002, 0.380899996, 0.347600013, 0.5), color("MainColors.Green", 0.114, 0.929, 0.514), { propertyPath: cname("MainColors.HPBarOpacity"), value: { $type: "Float", Value: 0.25 } }] },
      { styleID: cname("MainColors"), state: cname("Techie"), properties: [color("MainColors.SubtitleSpeaker", 1, 0.5, 0)] },
    ] } } };
    // Two style files with colors of their own: a red follows Main, a cyan stays, since Second is the game's.
    const { OwnStyles, RedSheets, sheetTextures } = require("../dist/themeRecolor.js"), { paintAside } = require("../dist/themePaint.js"), { PNG } = require("pngjs");
    const own = (r, g, b) => ({ Data: { RootChunk: { styles: [{ styleID: cname("X"), state: cname("Default"), properties: [color("X.Color", r, g, b, 0.7), { propertyPath: cname("X.Size"), value: { $type: "Float", Value: 3 } }] }] } } });
    // Each sheet's left half is the part that follows, the right half another picture. Red at half opacity, as the game keeps it.
    const uv = (Left, Right) => ({ Left, Top: 0, Right, Bottom: 1 }), reds = RedSheets.flatMap(sheetTextures), painted = [], imported = [];
    const atlas = (s) => ({ Data: { RootChunk: { slots: { Elements: sheetTextures(s).map((at) => ({ texture: { DepotPath: { $value: at } }, parts: [{ partName: cname(s.parts === "all" ? "any" : s.parts[0]), clippingRectInUVCoords: uv(0, 0.5) }, ...(s.parts === "all" ? [] : [{ partName: cname("logo"), clippingRectInUVCoords: uv(0.5, 1) }])] })) } } } });
    const files = new Map([[OwnStyles[0], own(0.8, 0.2, 0.18)], [OwnStyles[1], own(0.3, 0.9, 1)], ...RedSheets.map((s) => [s.atlas, atlas(s)])]);
    const bridge = {
      toJson: async (at) => {
        if (at.endsWith("main_colors.inkstyle")) return { json: JSON.stringify(game) };
        if (!files.has(at)) throw new Error(`'${at}' is not in the loaded archives`);
        return { json: JSON.stringify(files.get(at)) };
      },
      fromJson: async (file, o) => (fs.mkdirSync(path.dirname(file), { recursive: true }), fs.writeFileSync(file, o.json)),
      toPng: async (at, file) => {
        const png = new PNG({ width: 4, height: 2 });
        for (let i = 0; i < 8; i++) png.data.set([100, 10, 10, 128], i * 4);
        fs.writeFileSync(file, PNG.sync.write(png));
      },
      importFile: async (file, raw, archive, _keep, _template, setup) => {
        const to = path.join(archive, path.relative(raw, file).replace(/\.png$/, ".xbm"));
        imported.push(setup.compression);
        fs.mkdirSync(path.dirname(to), { recursive: true });
        fs.copyFileSync(file, to);
      },
    };
    const t = { bridge, cache: path.join(tmp, "themecolorscache"), paint: async (job) => (painted.push(job.do), paintAside(require.resolve("../dist/themePaint.js"), job)) };
    let theme = tp.withTheme(tp.readTheme(dir), { backdrop: tp.readTheme(dir).backdrop, colors: { main: { main: { color: [0, 0, 1], glow: 1.5 } }, own: {} } });
    tp.writeTheme(dir, theme);
    assert.deepEqual(tp.readTheme(dir), theme);
    theme = await tp.applyTheme(t, dir, theme);
    const list = "base\\gameplay\\gui\\common\\main_colors.inkstyle";
    assert.deepEqual([theme.made.map((m) => m.path), painted, theme.applied === tp.themeKey(theme), tp.foreignTheme(dir, theme)], [[list, OwnStyles[0], ...reds], ["recolor"], true, []]);
    assert.deepEqual(imported, RedSheets.flatMap((s) => s.sizes.map(() => s.compression)));
    const mine = JSON.parse(fs.readFileSync(at(...OwnStyles[0].split("\\")), "utf8")).Data.RootChunk.styles[0].properties;
    assert.ok(mine[0].value.Value.Blue > 0.5 && mine[0].value.Value.Red < 0.2 && mine[0].value.Value.Alpha === 0.7 && mine[1].value.Value === 3, "a style file's own red follows Main, the rest of it stays");
    const band = PNG.sync.read(fs.readFileSync(at(...reds[0].split("\\")))).data;
    assert.ok(band[2] > band[0] && band[8] > band[10] && band[3] === 128, "the band turns blue, the logo beside it stays red");
    const [normal, techie] = JSON.parse(fs.readFileSync(at(...list.split("\\")), "utf8")).Data.RootChunk.styles, v = (p) => p.value.Value;
    assert.deepEqual([v(normal.properties[0]), v(normal.properties[1]), v(normal.properties[2]), v(techie.properties[0])], [{ $type: "HDRColor", Red: 0, Green: 0, Blue: 1.5, Alpha: 0.5 }, v(game.Data.RootChunk.styles[0].properties[1]), 0.25, v(game.Data.RootChunk.styles[1].properties[0])]);
    assert.deepEqual(gameColors(game.Data.RootChunk).map((c) => c.name), ["MainColors.Red", "MainColors.Green"]);
    // One color by itself moves no picture, and with the same main colors none is painted again.
    theme = await tp.applyTheme(t, dir, tp.withTheme(theme, { ...theme, colors: { ...theme.colors, own: { "MainColors.Green": { color: [1, 1, 1], glow: 1 } } } }));
    assert.deepEqual([painted.length, theme.made.length], [1, 2 + reds.length]);
    theme = await tp.applyTheme(t, dir, tp.withTheme(theme, { ...theme, colors: { main: {}, own: theme.colors.own } }));
    assert.deepEqual([painted.length, theme.made.map((m) => m.path), fs.existsSync(at(...reds[0].split("\\")))], [1, [list], false]);
    // One that somebody else made is named before Apply writes over it.
    fs.mkdirSync(path.dirname(at(...reds[0].split("\\"))), { recursive: true });
    fs.writeFileSync(at(...reds[0].split("\\")), "theirs");
    assert.deepEqual(tp.foreignTheme(dir, tp.withTheme(theme, { ...theme, colors: { main: { main: { color: [0, 1, 0], glow: 1 } }, own: {} } })), [reds[0]]);
    // The colors taken back leave nothing of it in the project.
    theme = await tp.applyTheme(t, dir, tp.withTheme(theme, { ...theme, colors: tc.noColors() }));
    assert.deepEqual([theme.made, fs.existsSync(at(...list.split("\\")))], [[], false]);
  });

  await check("theme editor: Try in Game adds the versions as themes to switch to, and stopping leaves none of them", async () => {
    const tp = require("../dist/themeProject.js"), tc = require("../dist/themeColors.js"), dir = path.join(tmp, "themetry"), at = (p) => path.join(dir, "source", "archive", ...p.split("\\"));
    fs.mkdirSync(at(""), { recursive: true });
    const cname = (v) => ({ $type: "CName", $storage: "string", $value: v }), red = { propertyPath: cname("MainColors.Red"), value: { $type: "HDRColor", Value: { Red: 1, Green: 0.25, Blue: 0.25, Alpha: 0.5 } } }, size = { propertyPath: cname("MainColors.ReadableSmall"), value: { $type: "Int32", Value: 30 } };
    const johnny = { $type: "inkStyleTheme", styleResource: { DepotPath: { $type: "ResourcePath", $storage: "string", $value: "base\\themes\\johnny.inkstyle" }, Flags: "Default" }, themeID: cname("Johnny") };
    const game = { Data: { RootChunk: { $type: "inkStyleResource", styles: [{ state: cname("Default"), properties: [red, size] }, { state: cname("Techie"), properties: [size] }], themes: [johnny] } } };
    const t = { cache: path.join(tmp, "themetry-cache"), paint: async () => {}, bridge: { toJson: async (p) => (p.endsWith("main_colors.inkstyle") ? { json: JSON.stringify(game) } : { json: null }), fromJson: async (file, o) => fs.writeFileSync(file, o.json) } };
    const own = (color) => ({ main: {}, own: { "MainColors.Red": { color, glow: 1 } } }), list = "base\\gameplay\\gui\\common\\main_colors.inkstyle", tries = (...ids) => ids.map((i) => `edge\\theme_try\\${i}.inkstyle`), root = (p) => JSON.parse(fs.readFileSync(at(p), "utf8")).Data.RootChunk;
    const versions = [{ id: "v1", name: "Blue", colors: own([0, 0, 1]) }, { id: "v3", name: "Lime", colors: own([0, 1, 0]) }];
    let theme = tp.withTheme({ ...tp.readTheme(dir), trying: { at: new Date(0).toISOString(), versions: [] } }, { backdrop: tp.readTheme(dir).backdrop, versions });
    tp.writeTheme(dir, theme);
    assert.deepEqual(tp.readTheme(dir), theme, "versions and the try come back as they were kept");
    theme = await tp.applyTheme(t, dir, theme);
    // The theme itself is the game's own here: the list is written all the same, with no other color in it.
    assert.deepEqual(theme.made.map((m) => m.path), [list, ...tries("game", "v1", "v3")]);
    assert.deepEqual([root(list).styles, root(list).themes.map((x) => [x.themeID.$value, x.styleResource.DepotPath.$value])], [game.Data.RootChunk.styles, [["Johnny", johnny.styleResource.DepotPath.$value], ["EdgeTry_game", tries("game")[0]], ["EdgeTry_v1", tries("v1")[0]], ["EdgeTry_v3", tries("v3")[0]]]]);
    const color = (id) => root(tries(id)[0]).styles[0].properties[0].value.Value;
    assert.deepEqual([color("game"), color("v1"), color("v3")], [red.value.Value, { Red: 0, Green: 0, Blue: 1, Alpha: 0.5 }, { Red: 0, Green: 1, Blue: 0, Alpha: 0.5 }]);
    assert.deepEqual([root(tries("v1")[0]).styles.length, root(tries("v1")[0]).styles[0].properties.length, root(tries("v1")[0]).themes], [1, 1, []], "colors only, and no themes in a theme");
    assert.deepEqual([theme.trying.versions, Date.now() - Date.parse(theme.trying.at) < 60000, tp.foreignTheme(dir, theme)], [versions, true, []]);
    // Applied for something else, the running game still knows the versions; one that changed it does not.
    const first = (theme = { ...theme, trying: { ...theme.trying, at: "2026-12-31T10:00:00.000Z" } }).trying.at;
    theme = await tp.applyTheme(t, dir, tp.withTheme(theme, { ...theme, colors: own([1, 1, 1]) }));
    assert.deepEqual([theme.trying.at, root(list).styles[0].properties[0].value.Value.Blue, root(list).themes.length], [first, 1, 4]);
    theme = await tp.applyTheme(t, dir, tp.withTheme(theme, { ...theme, versions: [versions[1], { ...versions[0], colors: own([0, 0.5, 1]) }] }));
    assert.notEqual(theme.trying.at, first);
    // Stopped: the theme for players is as if there had been no versions, which stay with the theme.
    const { trying: _t, ...rest } = theme;
    theme = await tp.applyTheme(t, dir, rest);
    assert.deepEqual([theme.made.map((m) => m.path), root(list).themes, fs.existsSync(path.join(dir, "source", "archive", "edge")), theme.versions.length, theme.trying], [[list], [johnny], false, 2, undefined]);
    assert.deepEqual(tp.takeOutTheme(dir, theme).versions, theme.versions);
    // From somebody else, and too many.
    assert.deepEqual(tc.cleanVersions([{ id: "../x", name: "a" }, null, { id: "v2", name: "  " }, { id: "v2", name: "twice" }]), [{ id: "v2", name: "Version 2", colors: tc.noColors() }]);
    assert.equal(tc.cleanVersions(Array.from({ length: 20 }, (_, i) => ({ id: `v${i + 1}` }))).length, tc.MaxVersions);
  });

  await check("theme editor: the city on the map follows the main colors, and nothing else of its files changes", async () => {
    const tp = require("../dist/themeProject.js"), tc = require("../dist/themeColors.js"), tm = require("../dist/themeMap.js"), dir = path.join(tmp, "thememap"), at = (p) => path.join(dir, "source", "archive", ...p.split("\\"));
    const cname = (v) => ({ $type: "CName", $storage: "string", $value: v }), file = (v) => ({ DepotPath: { $type: "ResourcePath", $storage: "string", $value: v } });
    const rgb = ([Red, Green, Blue], Alpha = 255) => ({ $type: "Color", Alpha, Blue, Green, Red }), made = (base, ...values) => ({ $type: "CMaterialInstance", baseMaterial: file(base), values });
    const cubes = () => made("base\\materials\\3d_map_cubes.mt", { $type: "Vector4", TransMin: { $type: "Vector4", W: 1, X: -5, Y: 2, Z: 3 } });
    const [soup, landmark, , , roads, , terrain] = tm.MapFiles.map((m) => m.path), other = "engine\\materials\\metal_base.remt", solid = "base\\materials\\3d_map_solid.mt";
    const files = new Map([
      [soup, { localMaterialBuffer: { materials: [cubes()], rawData: { Data: { Files: [{ RootChunk: cubes() }] } } }, name: "kept" }],
      [landmark, made(other, { $type: "Vector4", BaseColorScale: { $type: "Vector4", W: 1, X: 0.949, Y: 0.569, Z: 0.612 } }, { $type: "Color", EmissiveColor: rgb([242, 145, 156]) })],
      [roads, { localMaterialBuffer: { materials: [made(solid, { $type: "Color", Color: rgb([255, 0, 0], 70) }), made(solid, { $type: "Color", Color: rgb([28, 179, 191]) })] } }],
      [terrain, made("base\\materials\\3d_map_terrain.mt")],
    ].map(([p, r]) => [p, JSON.stringify({ Data: { RootChunk: r } })]));
    const color = (name, Red, Green, Blue) => ({ $type: "inkStyleProperty", propertyPath: cname(name), value: { $type: "HDRColor", Value: { $type: "HDRColor", Red, Green, Blue, Alpha: 1 } } });
    const list = JSON.stringify({ Data: { RootChunk: { styles: [{ state: cname("Default"), properties: [color("MainColors.Red", 1.1761, 0.3809, 0.3476), color("MainColors.Blue", 0.3686, 0.9647, 1), color("MainColors.Fullscreen_PrimaryBackgroundDark", 0.055, 0.055, 0.09)] }] } } });
    const wrote = [], bridge = {
      toJson: async (p) => {
        if (p.endsWith("main_colors.inkstyle")) return { json: list };
        if (!files.has(p)) throw new Error("not there");
        return { json: files.get(p) };
      },
      fromJson: async (to, o) => (wrote.push(path.basename(to)), fs.mkdirSync(path.dirname(to), { recursive: true }), fs.writeFileSync(to, o.json)),
      toPng: async () => { throw new Error("no pictures here"); },
    };
    fs.mkdirSync(path.join(dir, "source", "archive"), { recursive: true });
    // The main colors also repaint pictures, which this game has none of: colors set by themselves do not.
    const t = { bridge, cache: path.join(tmp, "thememap-cache"), paint: async () => {} }, none = tp.readTheme(dir), blue = { color: [0.1, 0.1, 0.5], glow: 1 };
    const own = (o) => tp.withTheme(none, { backdrop: none.backdrop, colors: { main: {}, own: o } }), read = (p) => JSON.parse(fs.readFileSync(at(p), "utf8")).Data.RootChunk;
    let theme = await tp.applyTheme(t, dir, own({ "CityMap.Buildings": blue, "CityMap.Roads": { color: [0.125, 1, 0], glow: 1 } }));
    assert.deepEqual(theme.made.map((m) => path.win32.basename(m.path)), ["main_colors.inkstyle", "3dmap_triangle_soup.mesh", "3dmap_mesh_static.mi", "3dmap_roads.mesh"]);
    const house = read(soup), [x, y, z] = [0.1, 0.1, 0.5].map((n) => Math.round(Math.cbrt(n) * 255)), houses = [house.localMaterialBuffer.materials[0], house.localMaterialBuffer.rawData.Data.Files[0].RootChunk];
    for (const m of houses) assert.deepEqual(m.values, [...cubes().values, { $type: "Color", BaseColorScale: rgb([x, y, z]) }], "both copies get the color, as the map's light needs it, and the edges stay the game's");
    const mark = read(landmark).values;
    assert.ok(house.name === "kept" && mark[0].BaseColorScale.Z > mark[0].BaseColorScale.X + 0.2 && mark[1].EmissiveColor.Blue > mark[1].EmissiveColor.Red + 50);
    const [behind, road] = read(roads).localMaterialBuffer.materials.map((m) => m.values[0].Color);
    assert.deepEqual(road, rgb([128, 255, 0]));
    assert.ok(behind.Blue > behind.Red + 50 && behind.Alpha === 70, `the roads seen through the houses turn with them: ${JSON.stringify(behind)}`);
    // Another color that is not the map's writes none of it again, and the map's colors taken back take its files out.
    wrote.length = 0;
    theme = await tp.applyTheme(t, dir, tp.withTheme(theme, { ...theme, colors: { main: {}, own: { ...theme.colors.own, "MainColors.Red": blue } } }));
    assert.deepEqual([wrote, theme.made.length, tp.readTheme(dir).mapped], [["main_colors.inkstyle"], 4, undefined]);
    tp.writeTheme(dir, theme);
    assert.equal(tp.readTheme(dir).mapped, theme.mapped);
    fs.writeFileSync(at(roads), "theirs");
    assert.deepEqual(tp.foreignTheme(dir, theme), [roads]);
    theme = await tp.applyTheme(t, dir, tp.withTheme(theme, { ...theme, colors: { main: {}, own: { "MainColors.Red": blue } } }));
    assert.deepEqual([theme.made.length, theme.mapped, fs.existsSync(at(soup))], [1, undefined, false]);
    // The main colors move the city too; the ground takes the hue of Dark and stays as light as it was.
    const game = [{ name: "MainColors.Red", value: [1.1761, 0.3809, 0.3476] }, { name: "MainColors.Blue", value: [0.3686, 0.9647, 1] }, { name: "MainColors.Fullscreen_PrimaryBackgroundDark", value: [0.055, 0.055, 0.09] }, ...tm.MapColors];
    const violet = tc.paintList(game, tc.ColorSets.find((s) => s.id === "violet").colors), still = tc.paintList(game, tc.noColors()), sum = (c) => c[0] + c[1] + c[2];
    const [b, g, was] = [violet.get("CityMap.Buildings"), violet.get("CityMap.Ground"), still.get("CityMap.Ground")];
    assert.ok(b[2] > b[0] && b[0] > b[1] && g[2] > g[0] && g[0] > g[1] && Math.abs(sum(g) - sum(was)) < 0.06, JSON.stringify([b, g, was]));
    assert.deepEqual([tc.leaderOf("CityMap.Roads"), tc.groupOf("CityMap.Ground"), tc.colorName("CityMap.BuildingEdges")], ["second", "Dark", "City Map Building Edges"]);
  });

  await check("ink layout: a text is drawn and measured in the letters the game gives it", () => {
    const { inkDrawables, InkHandles } = require("../dist/inkLayout.js"), none = { left: 0, top: 0, right: 0, bottom: 0 }, seen = [];
    const text = (letterCase) => ({ $type: "inkTextWidget", name: "t", text: "Perk Points", letterCase, size: { X: 10, Y: 10 }, visible: 1, opacity: 1, fontSize: 40, fitToContent: 1, tintColor: { Red: 1, Green: 1, Blue: 1, Alpha: 1 }, effects: [], layout: { anchor: "TopLeft", anchorPoint: { X: 0, Y: 0 }, margin: none, padding: none, HAlign: "Fill", VAlign: "Fill" }, renderTransform: { rotation: 0, scale: { X: 1, Y: 1 }, shear: { X: 0, Y: 0 }, translation: { X: 0, Y: 0 } }, renderTransformPivot: { X: 0.5, Y: 0.5 } });
    const draw = (letters) => inkDrawables(new InkHandles(undefined), text(letters), { full: true, partSize: () => undefined, textSize: (x) => (seen.push(x.value), { w: 1, h: 1 }) }).find((d) => d.text)?.text.value;
    assert.deepEqual(["UpperCase", "LowerCase", "OriginalCase", undefined].map(draw), ["PERK POINTS", "perk points", "Perk Points", "Perk Points"]);
    assert.ok(seen.includes("PERK POINTS"));
  });

  await check("theme editor: a font is read, shared out over the game's weights, and made larger without touching the one it came from", () => {
    const { readFont, sizedFont } = require("../dist/fontFile.js"), tf = require("../dist/themeFonts.js"), bytes = fs.readFileSync(kenpixel), font = readFont(bytes), main = tf.Families[0];
    assert.deepEqual([font.family, font.kind, font.variable, font.italic, font.sizes, font.locked, font.has("A"), font.has("\u4e00")], ["KenPixel", "ttf", false, false, true, false, true, false]);
    const before = Buffer.from(bytes), large = sizedFont(bytes, 1.25);
    assert.ok(Math.abs(readFont(large).width(tf.Sample) / font.width(tf.Sample) - 1.25) < 0.002);
    assert.ok(before.equals(bytes), "the font it was made from stays as it was");
    // The whole file's sum is the one the format asks for.
    let all = 0;
    for (let p = 0; p < large.length; p += 4) all = (all + ((large[p] ?? 0) * 2 ** 24 + ((large[p + 1] ?? 0) << 16) + ((large[p + 2] ?? 0) << 8) + (large[p + 3] ?? 0))) >>> 0;
    assert.equal(all, 0xb1b0afba);
    for (const [make, says] of [[() => Buffer.from("ttcf00000000"), /\.ttc/], [() => Buffer.from("wOF200000000"), /web font/], [() => Buffer.from("hello, no font here"), /not a font/], [() => Buffer.alloc(0), /not a font/], [() => bytes.subarray(0, 3000), /damaged/]]) assert.throws(() => readFont(make()), says);
    const own = (weight, italic = false) => ({ pick: { file: `f${weight}${italic ? "i" : ""}.ttf`, name: `F ${weight}` }, font: { weight, italic } });
    const shared = (family, ...c) => Object.values(tf.shareOut(family, c)).map((p) => p.file);
    assert.deepEqual(shared(main, own(700), own(400)), ["f400.ttf", "f400.ttf", "f700.ttf", "f700.ttf"]);
    assert.deepEqual(shared(tf.Families[2], own(400), own(400, true), own(700)), ["f400.ttf", "f400i.ttf", "f700.ttf", "f400i.ttf"]);
    assert.deepEqual(shared(main, own(300, true)), Array(4).fill("f300i.ttf"), "a slanted one alone is taken all the same");
    assert.equal(tf.fittingSize(main, { width: () => main.wide * 1.25 }), 0.8);
    assert.equal(tf.fittingSize(main, { width: () => 1 }), 1.4);
  });

  await check("theme editor: the fonts of a theme that came from anywhere hold only files of the project, and say who is left out", () => {
    const tf = require("../dist/themeFonts.js"), pick = (file, name = "N") => ({ file, name });
    assert.deepEqual(tf.cleanFonts({ main: { size: 9, files: { Medium: pick("a_1.ttf"), Bold: pick("..\\x.ttf"), Regular: pick("a.exe"), Nothing: pick("a.ttf") } }, code: { size: 1, files: {} }, headings: { size: "x", files: null }, other: { size: 2, files: {} }, digital: 3 }), { main: { size: 2, files: { Medium: pick("a_1.ttf") } } });
    for (const x of [null, 1, "a", []]) assert.deepEqual(tf.cleanFonts(x), {});
    const all = (c) => ({ has: (l) => c(l.codePointAt(0)) });
    assert.deepEqual(tf.languagesMissing(all((n) => n < 128)), ["French", "German", "Italian", "Spanish", "Portuguese", "Polish", "Czech", "Hungarian", "Turkish"]);
    assert.deepEqual(tf.languagesMissing(all((n) => n < 256)), ["French", "Polish", "Czech", "Hungarian", "Turkish"]);
    assert.deepEqual([tf.languagesMissing(all(() => true)), tf.writesCyrillic(all(() => true)), tf.writesCyrillic(all((n) => n < 256))], [[], true, false]);
    // A chosen font without Russian letters leaves those two languages the game's file; a size alone reaches them too.
    const at = (fonts, cyrillic) => tf.fontFiles(fonts, () => cyrillic).map((f) => `${f.path.split("\\").pop()} ${f.from ?? "game"} ${f.size}`), medium = { main: { size: 1, files: { Medium: pick("a.ttf") } } };
    assert.deepEqual(at(medium, false), ["raj-medium.fnt a.ttf 1"]);
    assert.deepEqual(at(medium, true), ["raj-medium.fnt a.ttf 1", "rajdhani_medium_neu.fnt a.ttf 1"]);
    assert.equal(at({ main: { size: 1.2, files: { Medium: pick("a.ttf") } } }, false).length, 5);
    assert.deepEqual(at({}, true), []);
    const { fontsListed } = require("../dist/installedFonts.js");
    assert.deepEqual(fontsListed("\r\nHKEY_LOCAL_MACHINE\\X\r\n    Arial (TrueType)    REG_SZ    arial.ttf\r\n    My Font (OpenType)    REG_SZ    D:\\f\\my font.otf\r\n    Cambria (TrueType)    REG_SZ    cambria.ttc\r\n    Roman    REG_SZ    roman.fon\r\n", "C:\\Windows\\Fonts"), [{ name: "Arial", file: "C:\\Windows\\Fonts\\arial.ttf" }, { name: "My Font", file: "D:\\f\\my font.otf" }]);
  });

  await check("theme editor: Apply writes the fonts at the game's own places, each at its size, and takes them out again", async () => {
    const tp = require("../dist/themeProject.js"), { readFont } = require("../dist/fontFile.js"), dir = path.join(tmp, "themefonts"), at = (...p) => path.join(dir, "source", "archive", ...p);
    fs.mkdirSync(at(), { recursive: true });
    const p = await tp.addFont(dir, kenpixel), again = await tp.addFont(dir, kenpixel), wide = (b) => readFont(b).width("Night City"), game = fs.readFileSync(kenpixel);
    assert.deepEqual([p, again], [{ file: "kenpixel.ttf", name: "KenPixel Regular" }, p]);
    fs.writeFileSync(path.join(dir, "no.ttf"), "nothing");
    await assert.rejects(tp.addFont(dir, path.join(dir, "no.ttf")), /^Error: no\.ttf is not a font the game takes/);
    const { fontFile } = require("../dist/inkWrite.js");
    const bridge = { toJson: async () => ({ json: fontFile(game.toString("base64")) }), fromJson: async (file, o) => (fs.mkdirSync(path.dirname(file), { recursive: true }), fs.writeFileSync(file, o.json)) }, t = { bridge, cache: path.join(tmp, "themefonts-cache"), paint: async () => {} };
    const written = (f) => Buffer.from(JSON.parse(fs.readFileSync(f, "utf8")).Data.RootChunk.fontBuffer.Bytes, "base64"), fonts = (...x) => at("base", "gameplay", "gui", "fonts", ...x);
    const none = tp.readTheme(dir), keyWithout = tp.themeKey(none);
    let theme = tp.withTheme(none, { backdrop: none.backdrop, fonts: { main: { size: 1.25, files: { Medium: p } }, digital: { size: 1, files: { Regular: p } }, headings: { size: 0.8, files: {} } } });
    assert.notEqual(tp.themeKey(theme), keyWithout);
    theme = await tp.applyTheme(t, dir, theme);
    // Four weights and Russian's Semi-Bold (this font has no Russian letters), the headings' four, and one.
    assert.equal(theme.made.length, 10);
    for (const [f, k] of [[fonts("raj", "raj-medium.fnt"), 1.25], [fonts("raj", "raj-bold.fnt"), 1.25], [fonts("digital_readout", "digitalreadoutupright.fnt"), 1], [fonts("blender", "book", "blenderpro-book.fnt"), 0.8]]) assert.ok(Math.abs(wide(written(f)) / wide(game) - k) < 0.002, `${path.basename(f)} is ${wide(written(f)) / wide(game)}, not ${k}`);
    tp.writeTheme(dir, theme);
    assert.deepEqual(tp.readTheme(dir), theme);
    assert.equal(theme.applied, tp.themeKey(theme));
    // One that somebody else put there is asked about; what Apply made is not.
    assert.deepEqual(tp.foreignTheme(dir, theme), []);
    fs.writeFileSync(fonts("raj", "raj-bold.fnt"), "theirs");
    assert.deepEqual(tp.foreignTheme(dir, theme), ["base\\gameplay\\gui\\fonts\\raj\\raj-bold.fnt"]);
    fs.rmSync(path.join(dir, "source", "raw", "theme", p.file));
    await assert.rejects(tp.applyTheme(t, dir, theme), /Choose it again/);
    theme = await tp.applyTheme(t, dir, tp.withTheme(theme, { backdrop: theme.backdrop }));
    assert.deepEqual([theme.made, tp.themeKey(theme)], [[], keyWithout]);
    assert.ok(!fs.existsSync(fonts("raj", "raj-medium.fnt")));
  });

  await check("theme editor: what is outside the game's list follows the nearest main color, picture and all", () => {
    const rc = require("../dist/themeRecolor.js");
    assert.deepEqual([[1.18, 0.38, 0.35], [0.37, 0.96, 1], [1.3, 1, 0.3], [0.1, 0.93, 0.5], [1, 1, 1], [0.02, 0.02, 0.02], [0.05, 0.05, 0.12]].map(rc.leadOf), ["main", "second", "highlight", "good", "text", "dark", "dark"]);
    assert.deepEqual([rc.markedLead(rc.followsMark("second")), rc.markedLead("MainColors.Red"), rc.markedLead(undefined)], ["second", undefined, undefined]);
    const mains = { main: [1.1761, 0.3809, 0.3476], second: [0.3686, 0.9647, 1], highlight: [1.33, 1, 0.3], good: [0.114, 0.929, 0.514], dark: [0.05, 0.05, 0.08], text: [1, 1, 1] };
    assert.equal(rc.pixelShift(mains, { main: {}, own: { "MainColors.Red": { color: [0, 1, 0], glow: 1 } } }), undefined, "one color by itself changes no picture");
    assert.deepEqual(rc.followed([0.3, 0.9, 1], mains, { main: { main: { color: [0, 1, 0], glow: 1 } }, own: {} }), [0.3, 0.9, 1]);
    const violet = { main: { main: { color: [0.69, 0.44, 1], glow: 1.2 }, dark: { color: [0.06, 0.04, 0.12], glow: 1 } }, own: {} }, shift = rc.pixelShift(mains, violet), table = rc.shiftTable(shift, 33);
    // The dark reds of the game's pictures: the table gives what the exact way gives.
    let worst = 0;
    for (let r = 0; r <= 160; r += 8) for (const k of [0, 0.15, 0.4]) {
      const c = [r, Math.round(r * k), Math.round(r * k)], p = { width: 1, height: 1, data: Uint8Array.from([...c, 255]) }, want = shift(c.map((v) => v / 255));
      rc.repaint(p, { x: 0, y: 0, w: 1, h: 1 }, table);
      worst = Math.max(worst, ...want.map((v, i) => Math.abs(v * 255 - p.data[i])));
    }
    assert.ok(worst < 6, `the table is ${worst} of 255 from the exact color`);
    // Half see-through: the same color, kept multiplied by its opacity. Outside the part, and where there is nothing, all stays.
    const p = { width: 3, height: 1, data: Uint8Array.from([120, 20, 20, 255, 60, 10, 10, 128, 60, 10, 10, 128]) }, none = { width: 1, height: 1, data: Uint8Array.from([0, 0, 0, 90]) };
    rc.repaint(p, { x: 0, y: 0, w: 2, h: 9 }, table);
    rc.repaint(none, { x: 0, y: 0, w: 1, h: 1 }, table);
    assert.ok([0, 1, 2].every((i) => Math.abs(p.data[i] / 2 - p.data[4 + i]) <= 2) && p.data[2] > p.data[0]);
    assert.deepEqual([[...p.data.subarray(7)], [...none.data]], [[128, 60, 10, 10, 128], [0, 0, 0, 90]]);
  });

  await check("an ad's picture: moving, sizing, turning and what it snaps to", () => {
    const a = require("../dist/adPlace.js"), p = { x: 100, y: 100, w: 80, h: 40, turn: 0 }, lines = a.linesFor(1000, 500, [{ x: 300, y: 300, w: 100, h: 100, turn: 0 }, { x: 500, y: 250, w: 1000, h: 500, turn: 0 }]);
    assert.deepEqual(lines, { x: [0, 500, 1000, 250, 300, 350], y: [0, 250, 500, 250, 300, 350] }, "one that covers the screen gives no lines of its own");
    assert.deepEqual(a.moved(p, 107, 3, lines, 6), { place: { ...p, x: 210, y: 103 }, on: { x: [250], y: [] } }, "its right side on the other's left");
    assert.deepEqual(a.moved(p, 107, 3, undefined, 6).place, { ...p, x: 207, y: 103 });
    assert.deepEqual(a.sized(p, { x: 1, y: 0 }, [140, 100], [160, 130], false, undefined, 6).place, { ...p, x: 110, w: 100 }, "the left side stays");
    assert.deepEqual(a.sized(p, { x: -1, y: -1 }, [60, 80], [20, 60], true, undefined, 6).place, { ...p, x: 80, y: 90, w: 120, h: 60 }, "the corner across stays, and the form");
    assert.deepEqual(a.sized(p, { x: 1, y: 0 }, [140, 100], [247, 100], false, lines, 6), { place: { ...p, x: 155, w: 190 }, on: { x: [250], y: [] } });
    // The side across stays where it is on a turned one too.
    const t = { ...p, turn: 90 }, big = a.sized(t, { x: 1, y: 0 }, [100, 140], [100, 170], false, undefined, 6).place;
    assert.ok(Math.abs(big.w - 110) < 1e-9 && Math.abs(big.x - 100) < 1e-9 && Math.abs(big.y - 115) < 1e-9);
    assert.ok(a.sized(p, { x: 1, y: 1 }, [140, 120], [-500, -500], true, undefined, 6).place.h >= 4, "never turned inside out");
    assert.equal(a.turnedTo(p, [100, 50], [150, 100], false).turn, 90);
    assert.equal(a.turnedTo(p, [100, 50], [101, 50], false).turn, 0, "nearly straight is straight");
    assert.equal(a.turnedTo(p, [100, 50], [100, 150], false).turn, 180);
    assert.deepEqual(a.regrown(p, 100, 60, "Left"), { ...p, x: 110, y: 110, w: 100, h: 60 });
    assert.ok(a.inside(t, [100, 138]) && !a.inside(t, [138, 100]));
    assert.equal(a.covers({ ...t, w: 2000, h: 2000 }, 1000, 500), false, "a turned one does not cover");
  });

  await check("ad editor: bars and clips on the timeline, and new moves", () => {
    const a = require("../dist/adTime.js"), { layerAt } = require("../dist/ads.js"), copy = (x) => JSON.parse(JSON.stringify(x));
    const layer = (more = {}) => ({ kind: "box", id: "l1", name: "", color: [1, 1, 1], opacity: 1, start: 0, end: 10, fadeIn: 0, fadeOut: 0, clips: [], place: { x: 500, y: 300, w: 200, h: 100, turn: 0 }, ...more });
    const ad = { version: 1, name: "T", length: 10, loop: 0, shape: "16x9", shapes: ["16x9", "9x16"], background: [0, 0, 0], light: [1, 1, 1], layers: [layer()] };
    // A bar that leaves an end of the ad fades there, once; the drag goes from how it was.
    let l = ad.layers[0], was = copy(l);
    a.sizeBar(l, was, "left", 2, 10);
    a.sizeBar(l, was, "left", 2.5, 10);
    assert.deepEqual([l.start, l.end, l.fadeIn, l.fadeOut], [2.5, 10, 0.5, 0]);
    a.sizeBar(l, was, "left", 0, 10);
    assert.deepEqual([l.start, l.fadeIn], [0, 0], "back where it was, as it was");
    a.sizeBar(l, was, "left", 30, 10);
    assert.ok(l.end - l.start > a.Least - 0.001);
    Object.assign(l, copy(was), { start: 2, end: 6, clips: [{ kind: "turn", id: "c1", start: 3, end: 4, ease: "smooth", to: 20 }] });
    was = copy(l);
    a.moveBar(l, was, 99, 10);
    assert.deepEqual([l.start, l.end, l.clips[0].start, l.clips[0].end], [6, 10, 7, 8], "its clips go with it, to the end and no further");
    // Snapping: an edge pulls, else the grid does.
    assert.equal(a.snapTime(3.96, [4.02], 0.1), 4.02);
    assert.equal(a.snapTime(3.96, [4.2], 0.1), 3.95);
    assert.equal(a.snapBoth(1.02, 2.02, [2], 0.1).toFixed(3), "-0.020", "its end lands, and its length stays");
    // The ad shorter: what was there to the end still is, a clip past it goes.
    const s = copy(ad);
    s.loop = 4;
    s.layers = [layer(), layer({ id: "l2", start: 1, end: 5, clips: [{ kind: "fade", id: "c1", start: 1, end: 5, ease: "smooth", to: 0 }, { kind: "fade", id: "c2", start: 4, end: 5, ease: "smooth", to: 1 }] })];
    a.setLength(s, 3);
    assert.deepEqual([s.length, s.loop, s.layers[0].end, s.layers[1].end, s.layers[1].clips.length, s.layers[1].clips[0].end], [3, 1.5, 3, 3, 1, 3]);
    a.setLength(s, 8);
    assert.deepEqual([s.layers[0].end, s.layers[1].end], [8, 8]);
    // Slides in from outside every shape, and stands in its own place after.
    ad.layers = [l = layer({ start: 1 })];
    const c = a.newClip(ad, l, { kind: "slide", way: "left" }, 5);
    l.clips.push(c);
    assert.deepEqual([c.start, c.end, c.to], [1, 2, [0, 0]]);
    for (const [shape, w] of [["16x9", 1024], ["9x16", 576]]) {
      const p = require("../dist/ads.js").placeIn(ad, l, shape);
      assert.ok(p.x + p.w / 2 + layerAt(ad, l, shape, 1).dx <= 0.01, `out of sight in ${shape}`);
      assert.equal(layerAt(ad, l, shape, 2).dx, 0);
      assert.ok(w);
    }
    const out = a.newClip(ad, l, { kind: "slide", way: "bottom", out: true }, 5);
    assert.deepEqual([out.start, out.end, out.ease, out.from], [9, 10, "in", undefined]);
    assert.ok(a.newClip({ ...ad, loop: 1 }, l, { kind: "slide", way: "bottom", out: true }, 5).end === 9, "gone before the way back begins");
    // Every kind changes something, at once.
    for (const kind of a.KindOrder.filter((k) => k !== "wipe")) {
      const now = a.valueNow(ad, l, kind, 5), n = a.newClip(ad, l, { kind }, 5);
      assert.ok(n.start === 5 && n.end === 6 && JSON.stringify(n.to) !== JSON.stringify(now), kind);
    }
    // Record: a clip up to the marker, the same one again, and one in two where another runs.
    ad.layers = [l = layer()];
    const id = a.clipUpTo(ad, l, "turn", 3);
    assert.deepEqual([l.clips[0].start, l.clips[0].end], [2, 3]);
    l.clips[0].to = 40;
    assert.equal(a.clipUpTo(ad, l, "turn", 3), id);
    assert.equal(a.clipUpTo(ad, l, "turn", 2.5), id);
    assert.deepEqual(l.clips.map((x) => [x.start, x.end, Math.round(x.to)]), [[2, 2.5, 20], [2.5, 3, 40]], "nothing moves by the cut");
    const next = a.clipUpTo(ad, l, "turn", 3.4);
    assert.deepEqual([l.clips.find((x) => x.id === next).start, l.clips.find((x) => x.id === next).end], [3, 3.4]);
    assert.equal(new Set(l.clips.map((x) => x.id)).size, 3);
    // What is seen, and the way back from it.
    const st = { dx: 10, dy: -5, scale: [2, 0.5], turn: 30, slant: [0, 0], opacity: 1, color: [1, 1, 1], glitch: 0, blur: 0 }, place = l.place, seen = a.seenAt(place, st);
    assert.deepEqual(seen, { x: 510, y: 295, w: 400, h: 50, turn: 30 });
    assert.deepEqual(a.placeFor(seen, st), place);
    assert.deepEqual([a.valueFor("slide", place, { ...place, x: 612.4 }, [1024, 576]), a.valueFor("grow", place, seen, [1, 1]), a.valueFor("turn", place, seen, [1, 1])], [[0.11, 0], [2, 0.5], 30]);
    assert.equal(a.heldUntil({ ...ad, loop: 8 }, l, { ...l.clips[0], id: "x" }), 2);
    assert.equal(a.moves(ad), true);
    assert.equal(a.moves({ ...ad, layers: [layer()] }), false);
  });

  await check("ad editor: the effects start and end out of sight, and share an angle", () => {
    const a = require("../dist/adTime.js"), { layerAt, adShape } = require("../dist/ads.js");
    const l = { id: "a", name: "a", kind: "box", color: [1, 1, 1], opacity: 1, start: 2, end: 10, fadeIn: 0, fadeOut: 0, place: { x: 512, y: 288, w: 200, h: 100, turn: 0 }, clips: [] };
    const ad = { version: 1, name: "x", length: 10, loop: 1, shape: "16x9", shapes: ["16x9"], background: [0, 0, 0], light: [1, 1, 1], layers: [l] }, see = (t) => layerAt(ad, l, "16x9", t), clip = (id) => l.clips.find((c) => c.id === id);
    const comes = clip(a.addMove(ad, l, { kind: "wipe" }, 5)), goes = clip(a.addMove(ad, l, { kind: "wipe", out: true }, 5));
    assert.deepEqual([comes.start, comes.end, comes.from, comes.to, comes.angle, goes.start, goes.end, goes.to], [2, 3, 0, 1, -90, 8, 9, 0]);
    assert.deepEqual([1, 3, 5, 9.5].map((t) => see(t).wipe.amount), [0, 1, 1, 0]);
    a.setAngle(l, "wipe", 45);
    assert.deepEqual([comes.angle, goes.angle, a.angleOf(l, "wipe")], [45, 45, 45]);
    const first = a.addMove(ad, l, { kind: "glitch" }, 5);
    assert.deepEqual(l.clips.filter((c) => c.kind === "glitch").map((c) => [c.start, c.end, c.to]), [[5, 5.1, 0.3], [5.3, 5.4, 0]]);
    assert.deepEqual([clip(first).to, see(5.2).glitch, see(6).glitch], [0.3, 0.3, 0]);
    a.addMove(ad, l, { kind: "light" }, 4);
    assert.deepEqual([3, 4.5, 6, 9.5].map((t) => see(t).light.amount), [-0.5, 0.5, 1.5, 1.5], "it does not pass back at the end");
    a.addMove(ad, l, { kind: "blur" }, 6);
    assert.equal(see(8).blur, 0.04);
    const { item, sequence } = adShape(ad, "x", "16x9", { atlas: "a", part: () => "p" }), node = item.children.find((c) => c.name === "a");
    assert.deepEqual(node.effects.map((e) => e.type), ["LinearWipe", "Glitch", "LightSweep", "BoxBlur"]);
    for (const e of node.effects) {
      const own = sequence.targets.flatMap((t) => t.steps).filter((s) => s.effect === e.type);
      assert.ok(own.length && own[0].start === 0 && Math.abs(own.at(-1).start + own.at(-1).duration - 10) < 1e-6 && own.every((s, i) => !i || Math.abs(s.start - own[i - 1].start - own[i - 1].duration) < 1e-6), `${e.type} runs from start to end`);
    }
  });

  await check("ad editor: a sheet holds every picture once, apart, and divides by two and three", () => {
    const { packSheet, sheetSize, SheetEdge } = require("../dist/adSheet.js");
    assert.deepEqual([sheetSize({ width: 4000, height: 2000 }, { w: 500, h: 250 }), sheetSize({ width: 100, height: 100 }, { w: 500, h: 250 }), sheetSize({ width: 4000, height: 2000 }, { w: 500, h: 500 })], [{ width: 1000, height: 500 }, { width: 100, height: 100 }, { width: 2000, height: 1000 }]);
    const many = Array.from({ length: 23 }, (_, i) => ({ file: `p${i}.png`, width: 7 + ((i * 97) % 900), height: 5 + ((i * 61) % 700) }));
    for (const list of [many, [{ file: "a", width: 1, height: 1 }], Array.from({ length: 12 }, (_, i) => ({ file: `b${i}`, width: 2048, height: 2048 }))]) {
      const s = packSheet(list), boxes = s.pictures;
      assert.ok(s.width % 24 === 0 && s.height % 24 === 0 && s.width <= 4096 && s.height <= 4096 && boxes.length === list.length);
      for (const [i, a] of boxes.entries()) {
        assert.ok(a.left >= SheetEdge && a.top >= SheetEdge && a.left + a.width + SheetEdge <= s.width && a.top + a.height + SheetEdge <= s.height, a.file);
        for (const b of boxes.slice(i + 1)) assert.ok(a.left + a.width + 2 * SheetEdge <= b.left || b.left + b.width + 2 * SheetEdge <= a.left || a.top + a.height + 2 * SheetEdge <= b.top || b.top + b.height + 2 * SheetEdge <= a.top, `${a.file} and ${b.file}`);
      }
    }
    const { width, height } = packSheet(many);
    assert.ok(many.reduce((n, p) => n + p.width * p.height, 0) / (width * height) > 0.6, "most of the sheet is used");
  });

  await check("ad editor: an ad from somebody else is cleaned", () => {
    const ap = require("../dist/adProject.js"), dir = path.join(tmp, "adbad"), at = path.join(dir, "source", "ads");
    fs.mkdirSync(at, { recursive: true });
    fs.writeFileSync(path.join(dir, "source", "keep.txt"), "keep");
    const ad = { name: "Bad", shape: "5x5", shapes: ["1x1", "7x7"], length: -1, background: ["x"], layers: [{ kind: "picture", file: "..\\..\\x.png" }, { kind: "text", text: "hi", font: "C:\\x", style: "Black", size: 1e9, id: "a", place: { x: NaN, w: -4 }, places: { "16x9": {}, "9x9": {} }, clips: [{ kind: "slide", to: 3, start: 0, end: 1 }, { kind: "constructor", to: 3, start: 0, end: 1 }, { kind: "fade", to: 0, start: 1, end: 2, ease: "x" }] }, { kind: "box", id: "a" }, null, 7] };
    fs.writeFileSync(path.join(at, "bad.redcode-ad.json"), JSON.stringify({ version: 1, ad, where: { groups: ["Adverts.Kabuki", "Adverts.X: evil"], instead: [{ id: "Adverts.Abydos", shapes: ["16x9", "c"] }, { id: "a b:\n  x", shapes: ["16x9"] }] }, made: [{ path: "..\\keep.txt", hash: "x" }, { path: "r6\\tweaks\\a.yaml", hash: "y", in: "resources" }, { path: "a.xbm", hash: "z", in: "elsewhere" }] }));
    fs.writeFileSync(path.join(at, "newer.redcode-ad.json"), '{"version":2}');
    fs.writeFileSync(path.join(at, "Not One.redcode-ad.json"), "{}");
    const [a, b, ...more] = ap.listAds(dir);
    assert.equal(more.length, 0);
    assert.match(b.error, /another version/);
    const s = a.setup, [text, box] = s.ad.layers;
    assert.deepEqual([s.ad.shape, s.ad.shapes, s.ad.length, s.ad.background, s.ad.layers.length], ["1x1", ["1x1"], 0.5, [0, 0, 0], 2]);
    assert.deepEqual([text.size, text.style, text.place, Object.keys(text.places), text.clips.map((c) => [c.kind, c.ease])], [1000, "Regular", { x: 512, y: 512, w: 1, h: 512, turn: 0 }, ["16x9"], [["fade", "smooth"]]]);
    assert.ok(box.id !== text.id);
    assert.deepEqual(s.where, { groups: ["Adverts.Kabuki"], instead: [{ id: "Adverts.Abydos", shapes: ["16x9"] }] });
    assert.deepEqual(s.made, [{ path: "r6\\tweaks\\a.yaml", hash: "y", in: "resources" }, { path: "a.xbm", hash: "z" }]);
    assert.throws(() => ap.adFile(dir, "..\\x"), /not the name/);
  });

  await check("ad editor: Apply writes an ad's files and its tweak, Take Out leaves none, and nothing foreign is lost", async () => {
    const ap = require("../dist/adProject.js"), tp = require("../dist/themeProject.js"), { runPaint } = require("../dist/themePaint.js"), { PNG } = require("pngjs");
    const dir = path.join(tmp, "adproject"), cache = path.join(tmp, "adcache"), at = (...p) => path.join(dir, "source", ...p);
    fs.mkdirSync(at("archive"), { recursive: true });
    const p = new PNG({ width: 90, height: 60 });
    for (let i = 0; i < p.data.length; i++) p.data[i] = [200, 100, 50, 128][i % 4];
    fs.writeFileSync(path.join(tmp, "Logo.PNG"), PNG.sync.write(p));
    const picture = await tp.addPicture(dir, path.join(tmp, "Logo.PNG"), "ads");
    assert.ok(fs.existsSync(at("raw", "ads", picture.file)));
    const bridge = { fromJson: async (out, { json }) => fs.writeFileSync(out, json), importFile: async (f, raw, archive, keep, template, setup) => (assert.equal(setup.compression, "TCM_DXTAlpha"), fs.mkdirSync(path.dirname(path.join(archive, path.relative(raw, f))), { recursive: true }), fs.copyFileSync(f, path.join(archive, path.relative(raw, f).replace(/\.png$/, ".xbm")))) };
    const t = { bridge, cache, paint: async (job) => runPaint(job) };
    const id = ap.addAd(dir, "Night Noodles!");
    assert.deepEqual([id, ap.addAd(dir, "night noodles")], ["night_noodles", "night_noodles_2"]);
    let s = ap.readAd(dir, id);
    assert.equal(s.where.groups.length, 17);
    await assert.rejects(ap.applyAd(t, dir, "My Mod", id, s), /nothing in it/);
    const layer = (o) => ({ name: o.id, color: [1, 1, 1], opacity: 1, start: 0, end: 10, fadeIn: 0, fadeOut: 0, clips: [], ...o });
    s.ad.layers = [layer({ id: "t", kind: "text", text: 'Say "NOODLES": 5', font: "base\\gameplay\\gui\\fonts\\raj\\raj.inkfontfamily", style: "Bold", size: 60, align: "Center", place: { x: 512, y: 100, w: 400, h: 80, turn: 0 } }), layer({ id: "p", kind: "picture", file: picture.file, place: { x: 512, y: 300, w: 300, h: 200, turn: 0 } })];
    s.ad.shapes = ["16x9"];
    await assert.rejects(ap.applyAd(t, dir, "My Mod", id, { ...s, where: { groups: [], instead: [] } }), /shows nowhere/);
    s.where = { groups: ["Adverts.Kabuki"], instead: [{ id: "Adverts.Gotchrome", shapes: ["16x9", "1x1"] }] };
    ap.writeAd(dir, id, s);
    assert.deepEqual(ap.readAd(dir, id), s, "it comes back as it was kept");
    const f = ap.adFiles("My Mod", id);
    s = await ap.applyAd(t, dir, "My Mod", id, s);
    assert.deepEqual(s.made.map((m) => m.path), [...f.sheets, f.atlas, f.animations, f.library, f.tweak.path]);
    assert.deepEqual([ap.foreignAd(dir, "My Mod", id, s), s.applied === ap.adKey(s), fs.readdirSync(cache)], [[], true, []]);
    const sizes = f.sheets.map((x) => PNG.sync.read(fs.readFileSync(at("archive", ...x.split("\\"))))), [big] = sizes;
    assert.deepEqual(sizes.map((x) => [x.width, x.height]), [[120, 72], [60, 36], [40, 24]]);
    assert.deepEqual([...big.data.subarray((30 * 120 + 40) * 4, (30 * 120 + 40) * 4 + 4)], [200, 100, 50, 128], "a see-through picture goes in as it is: the import multiplies its opacity in");
    assert.deepEqual(fs.readFileSync(at("resources", ...f.tweak.path.split("\\")), "utf8").split("\n").slice(1), [
      "Adverts.my_mod_night_noodles:", "  $type: gamedataAdvertisement_Record", "  resource: my_mod\\ads\\night_noodles.inkwidget", "  definitions:", "    - Adverts.my_mod_night_noodles_16x9", "    - Adverts.my_mod_night_noodles_1x1", "",
      "Adverts.my_mod_night_noodles_16x9:", "  $type: gamedataAdvertisementFormatDef_Record", "  format: Format_16x9", "  libraryName: my_mod_night_noodles_16x9", "",
      "Adverts.my_mod_night_noodles_1x1:", "  $type: gamedataAdvertisementFormatDef_Record", "  format: Format_1x1", "  libraryName: my_mod_night_noodles_1x1", "",
      "Adverts.Kabuki.advertisements:", "  - !append Adverts.my_mod_night_noodles", "",
      "Adverts.Gotchrome:", "  resource: my_mod\\ads\\night_noodles.inkwidget", "  definitions:", "    - Adverts.my_mod_night_noodles_16x9", "    - Adverts.my_mod_night_noodles_1x1", "",
    ]);
    // Without the picture its sheet goes; a tweak changed by hand is named and stays.
    s = await ap.applyAd(t, dir, "My Mod", id, { ...s, ad: { ...s.ad, layers: s.ad.layers.slice(0, 1) } });
    assert.deepEqual([s.made.length, fs.existsSync(at("archive", ...f.atlas.split("\\")))], [3, false]);
    fs.appendFileSync(at("resources", ...f.tweak.path.split("\\")), "# mine\n");
    assert.deepEqual(ap.foreignAd(dir, "My Mod", id, s), [f.tweak.path]);
    s = ap.takeOutAd(dir, s);
    assert.deepEqual([s.made, fs.readdirSync(at("archive")), fs.readdirSync(at("resources", "r6", "tweaks", "my_mod"))], [[], [], [`ad_${id}.yaml`]]);
  });

  await check("ad editor: one screen of the city shows only this ad, and the game's own goes", async () => {
    const as = require("../dist/adScreens.js"), ap = require("../dist/adProject.js");
    const id = (v) => ({ $type: "TweakDBID", $storage: "string", $value: v }), at = (x) => ({ $type: "Vector4", X: x, Y: 2, Z: 3, W: 1 }), place = (v) => ({ DepotPath: { $type: "ResourcePath", $storage: "string", $value: v } });
    const part = (o) => ({ $type: "AdvertisementWidgetComponent", enableOverride: 0, adOverrideTDBID: id("0"), adGroupTDBID: id("0"), format: "Format_0_7x1", ...o });
    const own = part({ id: "77", format: "Format_9x16", adGroupTDBID: id("Adverts.Kabuki") }), device = (chunks, number = "77") => ({ $type: "worldEntityNode", entityTemplate: place("base\\gameplay\\devices\\advertising\\tall.ent"), instanceData: chunks ? { Data: { buffer: { Data: { CruidDict: { 0: number }, Chunks: chunks } } } } : null });
    const nodes = [
      { $type: "worldMeshNode", mesh: place("a.mesh") },
      { $type: "worldAdvertisementNode", mesh: place("base\\billboard_g.mesh"), format: "Format_16x9", adGroupTDBID: id("Adverts.LittleChina"), enableOverride: 0, adOverrideTDBID: id("0") },
      { $type: "worldAdvertisementNode", mesh: place("base\\billboard_h.mesh"), format: "Format_16x9", adGroupTDBID: id("Adverts.LittleChina"), enableOverride: 1, adOverrideTDBID: id("Adverts.Cirrus") },
      device([part({ adGroupTDBID: id("Adverts.Watson") })]),
      device(undefined),
      { $type: "worldAdvertisementNode", mesh: place("base\\odd.mesh"), format: "Format_0_7x1", adGroupTDBID: id("Adverts.Watson") },
      // What is said of a part that the template does not have, the game passes over.
      device([part({ adGroupTDBID: id("Adverts.Watson") })], "5"),
    ];
    const sector = (list, order) => ({ Data: { RootChunk: { nodes: list.map((n) => ({ Data: n })), nodeData: { Data: order.map((n, i) => ({ nodeIdx: n, transform: { position: at(i * 10) } })) } } } });
    // Entry 5 is the second place of node 1: an entry is a place, not a node.
    const game = sector(nodes, [0, 1, 2, 3, 4, 1, 5, 6]), template = { Data: { RootChunk: { components: [{ Data: own }], compiledData: { Data: { Chunks: [own] } } } } };
    const files = new Map(), calls = [], copy = (v) => JSON.parse(JSON.stringify(v));
    const request = async (method, p) => {
      calls.push([method, p]);
      if (method === "cr2w.toJson") return { json: JSON.stringify(p.path.endsWith(".ent") ? template : game) };
      if (method === "sector.nodes") return { items: game.Data.RootChunk.nodeData.Data.map((d, index) => ({ index, kind: nodes[d.nodeIdx].$type, hash: `h${index}`, transform: { position: [index * 10, 2, 3], rotation: [0, 0, 0, 1] } })) };
      if (method === "cr2w.fileToJson") return { json: files.get(p.file) };
      if (method === "cr2w.fromJson") return void (fs.mkdirSync(path.dirname(p.outFile), { recursive: true }), fs.writeFileSync(p.outFile, p.json));
      if (method === "sector.build") {
        const from = p.scene.objects.map((o) => o.from.index), all = game.Data.RootChunk.nodeData.Data, made = sector(from.map((i) => copy(nodes[all[i].nodeIdx])), from.map((_, i) => i));
        made.Data.RootChunk.nodeData.Data.forEach((d, i) => (d.transform.position = at(from[i] * 10)));
        // As REDbridge 0.25.0 does: the parts of a copy get new numbers.
        for (const { Data: n } of made.Data.RootChunk.nodes) if (n.instanceData) n.instanceData.Data.buffer.Data.CruidDict = { 0: "999" };
        files.set("sector", JSON.stringify(made)).set("block", JSON.stringify({ of: "built\\one.streamingsector" }));
        fs.writeFileSync(path.join(p.project, "one.xl"), "# theirs\nstreaming:\n  blocks: [ built\\one.streamingblock ]\n");
        return { sector: "sector", block: "block", xl: path.join(p.project, "one.xl"), sectorPath: "built\\one.streamingsector", blockPath: "built\\one.streamingblock", refused: [] };
      }
      throw new Error(method);
    };
    const S = "base\\worlds\\Exterior_1.streamingsector", found = await as.readScreens(request, S);
    assert.deepEqual(found.map((f) => [f.screen.entry, f.screen.shape, f.screen.name, f.now.always ?? f.now.list, f.screen.at[0]]), [[1, "16x9", "billboard_g", "Adverts.LittleChina", 10], [2, "16x9", "billboard_h", "Adverts.Cirrus", 20], [3, "9x16", "tall", "Adverts.Watson", 30], [4, "9x16", "tall", "Adverts.Kabuki", 40], [5, "16x9", "billboard_g", "Adverts.LittleChina", 50], [7, "9x16", "tall", "Adverts.Kabuki", 70]], "the odd shape and the mesh are left out; a device's template fills in what its place does not say");
    assert.ok(found.every((f) => f.screen.sector === S.toLowerCase()));
    assert.match(as.adWords(game, 2), /always shows/);
    assert.equal(as.adWords(game, 0), undefined);
    const dir = fs.mkdtempSync(path.join(tmp, "adscreen-")), src = (...p) => path.join(dir, "source", ...p), t = { bridge: { request, fromJson: async (out, { json }) => fs.writeFileSync(out, json) }, cache: path.join(tmp, "adscreencache"), paint: async () => undefined };
    fs.mkdirSync(src("archive"), { recursive: true });
    const name = ap.addAd(dir, "Only Here", undefined, { groups: [], instead: [], screens: [found[0].screen, found[2].screen, found[3].screen, { ...found[0].screen, entry: -1 }, { ...found[0].screen, sector: "..\\..\\x.streamingsector" }] });
    let s = ap.readAd(dir, name);
    assert.deepEqual(s.where.screens, [found[0].screen, found[2].screen, found[3].screen], "a made up one is dropped");
    s.ad.layers = [{ id: "t", name: "", kind: "gradient", to: [1, 0, 0], angle: 90, color: [0, 0, 1], opacity: 1, start: 0, end: 10, fadeIn: 0, fadeOut: 0, clips: [], place: { x: 512, y: 288, w: 1024, h: 576, turn: 0 } }];
    s.ad.shapes = ["16x9"];
    assert.deepEqual(ap.shapesToWrite(s), ["16x9", "9x16"], "a screen's shape comes with it");
    s = await ap.applyAd(t, dir, "My Mod", name, s);
    const f = ap.adFiles("My Mod", name), read = (p) => JSON.parse(fs.readFileSync(src("archive", ...p.split("\\")), "utf8")), record = `Adverts.${f.name}`;
    const list = read(f.screens.sector).Data.RootChunk.nodes.map((n) => n.Data);
    assert.deepEqual([list[0].enableOverride, list[0].adOverrideTDBID.$value, list[0].adGroupTDBID.$value], [1, record, "Adverts.LittleChina"]);
    const chunk = list[1].instanceData.Data.buffer.Data.Chunks[0];
    assert.deepEqual([chunk.enableOverride, chunk.adOverrideTDBID.$value, list[1].instanceData.Data.buffer.Data.CruidDict[0], list[1].entityTemplate.DepotPath.$value.split("\\").pop()], [1, record, "77", "tall.ent"], "its part keeps the game's number, by which the game finds it");
    assert.equal(list[2].entityTemplate.DepotPath.$value, f.screens.template(1), "one whose ad only its template names gets a template of the mod's own");
    const mine = read(f.screens.template(1)).Data.RootChunk;
    assert.deepEqual([mine.components[0].Data.adOverrideTDBID.$value, mine.compiledData.Data.Chunks[0].enableOverride], [record, 1]);
    assert.equal(read(f.screens.block).of, f.screens.sector);
    const xl = fs.readFileSync(src("resources", ...f.screens.xl.path.split("\\")), "utf8");
    assert.ok(xl.includes(f.screens.block) && !xl.includes("theirs") && !xl.includes("built"));
    const build = calls.find((c) => c[0] === "sector.build")[1];
    assert.deepEqual(build.removals.map((r) => [r.index, r.hash]), [[1, "h1"], [3, "h3"], [4, "h4"]]);
    assert.deepEqual(fs.readdirSync(t.cache), [], "the build folder is gone");
    // One whose place speaks of a part that is not there gets a template of the mod's own too.
    s.where.screens = [found[5].screen];
    s = await ap.applyAd(t, dir, "My Mod", name, s);
    assert.equal(read(f.screens.sector).Data.RootChunk.nodes[0].Data.entityTemplate.DepotPath.$value, f.screens.template(1));
    // A game update numbered the entries again: it is found by its place, or named when it is gone.
    s.where.screens = [{ ...found[0].screen, entry: 3 }];
    s = await ap.applyAd(t, dir, "My Mod", name, s);
    assert.equal(calls.filter((c) => c[0] === "sector.build").at(-1)[1].removals[0].index, 1);
    assert.ok(!fs.existsSync(src("archive", ...f.screens.template(1).split("\\"))), "the template nobody needs is gone");
    await assert.rejects(ap.applyAd(t, dir, "My Mod", name, { ...s, where: { ...s.where, screens: [{ ...found[0].screen, at: [500, 0, 0] }] } }), /not in the game any more/);
    s = ap.takeOutAd(dir, s);
    assert.deepEqual([s.made, fs.readdirSync(src("archive"))], [[], []]);
  });

  await check("ad editor: a video plays from its bar's start, and Apply takes only the Bink videos that are needed", async () => {
    const { placeIn, repeats } = require("../dist/ads.js"), ap = require("../dist/adProject.js"), vd = require("../dist/videos.js"), sp = require("../dist/startupProject.js");
    const dir = fs.mkdtempSync(path.join(tmp, "advideo-")), at = (...p) => path.join(dir, "source", ...p), bink = (fill, frames = 90) => {
      const h = Buffer.alloc(200, fill);
      h.write("KB2n");
      for (const [o, n] of [[4, 192], [8, frames], [20, 1280], [24, 720], [28, 30], [32, 1], [40, 0]]) h.writeUInt32LE(n, o);
      return h;
    };
    fs.mkdirSync(at("archive"), { recursive: true });
    fs.writeFileSync(path.join(dir, "Neon Sign!.bk2"), bink(7));
    const v = await vd.addAdVideo(dir, path.join(dir, "Neon Sign!.bk2"));
    assert.deepEqual(v, { file: "neon_sign.bk2", name: "Neon Sign!.bk2", w: 1280, h: 720, long: 3 });
    assert.equal((await vd.addAdVideo(dir, path.join(dir, "Neon Sign!.bk2"))).file, "neon_sign.bk2", "the same one is not copied twice");
    fs.writeFileSync(path.join(dir, "Neon Sign!.bk2"), bink(8));
    assert.equal((await vd.addAdVideo(dir, path.join(dir, "Neon Sign!.bk2"))).file, "neon_sign_2.bk2");

    const layer = (o) => ({ id: "v", name: "Sign", kind: "video", file: v.file, long: 3, color: [1, 1, 1], opacity: 1, start: 1, end: 8, fadeIn: 0, fadeOut: 0, clips: [], place: { x: 512, y: 288, w: 1024, h: 576, turn: 0 }, ...o });
    let s = ap.readAd(dir, ap.addAd(dir, "Sign"));
    ap.writeAd(dir, "sign", { ...s, ad: { ...s.ad, length: 8, loop: 0, shapes: ["16x9", "9x16"], layers: [layer(), layer({ id: "x", file: "..\\x.mp4" }), layer({ id: "y", file: "x.exe" })] } });
    s = ap.readAd(dir, "sign");
    assert.deepEqual(s.ad.layers.map((l) => [l.kind, l.file, l.long]), [["video", "neon_sign.bk2", 3]], "only names a video of the project can have");
    assert.deepEqual([repeats(s.ad.layers[0]), repeats(layer({ end: 4.05 })), repeats(layer({ end: 3 }))], [true, false, false]);
    const tall = placeIn(s.ad, s.ad.layers[0], "9x16");
    assert.ok(Math.abs(tall.w / tall.h - 16 / 9) < 0.001, "it keeps its form where it covers the screen");
    // The size: twice what is drawn, in steps, never larger than its own.
    const own = { width: 1920, height: 1080 };
    assert.deepEqual([vd.videoSize(own, { w: 1024, h: 576 }), vd.videoSize(own, { w: 200, h: 100 }), vd.videoSize(own, { w: 700, h: 100 }), vd.videoSize({ width: 3840, height: 2160 }, { w: 4000, h: 100 })], [undefined, [480, 272], [1440, 808], [1920, 1080]]);

    const bridge = { fromJson: async (out, { json }) => fs.writeFileSync(out, json) }, t = { bridge, cache: path.join(dir, "cache"), paint: async () => undefined }, id = "sign", f = ap.adFiles("My Mod", id), game = f.video(v.file);
    s = await ap.applyAd(t, dir, "My Mod", id, s);
    assert.deepEqual([game, s.made.map((m) => m.path), Object.keys(s.videos)], ["my_mod\\ads\\sign\\neon_sign.bk2", [game, f.animations, f.library, f.tweak.path], [game]]);
    assert.equal(fs.readFileSync(at("archive", ...game.split("\\"))).toString("latin1", 0, 4), "KB2j", "with the letter the game's own have");
    const written = () => [f.library, f.animations].map((p) => fs.readFileSync(at("archive", ...p.split("\\")), "utf8")), [widgets, moves] = written();
    assert.ok(widgets.includes("inkVideoWidget") && widgets.includes(JSON.stringify(game).slice(1, -1)) && moves.includes("inkanimVideoInterpolator"));
    assert.deepEqual([/"loop":\s*(1|true)/.test(widgets), /"synchronizeToAudio":\s*(1|true)/.test(moves)], [true, false], "longer than the video: over and over, and no sound to follow");
    ap.writeAd(dir, id, s);
    assert.deepEqual(ap.readAd(dir, id), s);
    assert.ok((await ap.adVideos(dir, "My Mod", id, s))[0].made, "one that is right is not made again");
    fs.appendFileSync(at("archive", ...game.split("\\")), "x");
    assert.deepEqual([ap.foreignAd(dir, "My Mod", id, s), (await ap.adVideos(dir, "My Mod", id, s))[0].made], [[game], undefined], "one changed by hand is named, and made again");
    s = await ap.applyAd(t, dir, "My Mod", id, s);
    fs.writeFileSync(at("raw", "ads", v.file), bink(9));
    assert.equal((await ap.adVideos(dir, "My Mod", id, s))[0].made, undefined, "another video under the same name too");
    s = await ap.applyAd(t, dir, "My Mod", id, { ...s, ad: { ...s.ad, layers: [layer({ kind: "box" })] } });
    assert.deepEqual([s.videos, fs.existsSync(at("archive", ...game.split("\\"))), fs.existsSync(at("raw", "ads", v.file))], [undefined, false, true], "without its layer the game's copy goes, and the modder's stays");
    fs.rmSync(at("raw", "ads", v.file));
    await assert.rejects(ap.applyAd(t, dir, "My Mod", id, { ...s, ad: { ...s.ad, layers: [layer()] } }), /not in the project's source\/raw\/ads any more/);

    // A card of the start has no video of its own: a video is a row there.
    assert.deepEqual(sp.cleanRows([{ kind: "card", id: "c", card: { ...s.ad, layers: [layer(), layer({ id: "b", kind: "box" })] } }]).find((r) => r.kind === "card").card.layers.map((l) => l.kind), ["box"]);
  });

  await check("ad editor: the preview draws an ad from the same steps the game's files have", () => {
    const { previewShape } = require("../dist/adPreview.js"), { InkPlay } = require("../dist/inkPlay.js"), { InkHandles, inkDrawables } = require("../dist/inkLayout.js");
    const at = { start: 0, end: 10, fadeIn: 0, fadeOut: 0, opacity: 0.5, color: [1, 0.5, 0] };
    const ad = { version: 1, name: "a", length: 10, loop: 0, shape: "16x9", shapes: ["16x9"], background: [0, 0, 0.2], light: [1, 1, 1], layers: [{ ...at, id: "t", name: "t", kind: "text", text: "HI", font: "base\\f\\raj.inkfontfamily", style: "Bold", size: 60, align: "Right", place: { x: 500, y: 100, w: 200, h: 100, turn: 0 }, clips: [{ id: "c", kind: "slide", to: [0.5, 0], start: 0, end: 10, ease: "linear" }] }, { ...at, id: "p", name: "p", kind: "picture", file: "x.png", place: { x: 500, y: 300, w: 100, h: 100, turn: 90 }, clips: [] }] };
    const { file, item } = previewShape(ad, "16x9"), root = file.items[item].root;
    const play = new InkPlay(root, file.sequences[0]);
    play.at(5);
    const list = inkDrawables(new InkHandles(undefined), root, { full: true, partSize: () => undefined, textSize: () => ({ w: 1, h: 1 }) });
    assert.deepEqual(list.map((d) => d.kind), ["rect", "image", "text"], "the lowest first");
    const [ground, image, text] = list;
    assert.deepEqual([ground.w, ground.h, ground.tint], [1024, 576, [0, 0, 0.2, 1]]);
    assert.deepEqual([image.atlas, image.part, image.opacity], ["own", "x.png", 0.5]);
    assert.deepEqual(image.m.map((n) => Math.round(n)), [0, 1, -1, 0, 550, 250]);
    assert.deepEqual([text.text.value, text.text.align, text.text.down, text.text.size, text.text.weight, text.m[4], text.m[5]], ["HI", "Right", "Center", 60, "Bold", 656, 50]);
  });

  await check("ad editor: one of the game's ads becomes layers and clips that draw the same", () => {
    const { copyAd } = require("../dist/adCopy.js"), { previewShape } = require("../dist/adPreview.js"), { InkPlay } = require("../dist/inkPlay.js"), { InkHandles, inkDrawables } = require("../dist/inkLayout.js");
    const at = { start: 0, end: 6, fadeIn: 0, fadeOut: 0, opacity: 1, color: [1, 0.5, 0] }, clip = (o) => ({ id: o.kind, ease: "linear", ...o });
    const ad = { version: 1, name: "a", length: 6, loop: 0, shape: "16x9", shapes: ["16x9", "1x1"], background: [0, 0, 0.2], light: [1, 1, 1], layers: [
      { ...at, id: "t", name: "t", kind: "text", text: "HI", font: "base\\gameplay\\gui\\fonts\\raj\\raj.inkfontfamily", style: "Bold", size: 60, align: "Center", place: { x: 500, y: 100, w: 200, h: 100, turn: 0 }, start: 1, fadeIn: 1, clips: [] },
      { ...at, id: "p", name: "p", kind: "picture", file: "x.png", color: [1, 1, 1], place: { x: 500, y: 300, w: 120, h: 80, turn: 30 }, clips: [clip({ kind: "slide", to: [0.25, 0], start: 1, end: 3 }), clip({ kind: "turn", to: 90, start: 2, end: 4 })] },
      { ...at, id: "b", name: "b", kind: "box", place: { x: 200, y: 400, w: 60, h: 60, turn: 0 }, clips: [clip({ kind: "grow", to: [2, 2], start: 0, end: 2 })] },
    ] };
    const show = (own, id, name) => {
      const { file, item } = previewShape(own, id), root = structuredClone(file.items[item].root), play = new InkPlay(root, file.sequences[0]);
      return (t) => (play.at(t), inkDrawables(new InkHandles(undefined), root, { full: true, partSize: () => undefined, textSize: () => ({ w: 60, h: 60 }) }).filter((d) => d.opacity > 0.001).map((d) => ({ kind: d.kind, all: [...d.m.slice(0, 4).map((n, i) => n * (i < 2 ? d.w : d.h)), d.m[0] * d.w * 0.5 + d.m[2] * d.h * 0.5 + d.m[4], d.m[1] * d.w * 0.5 + d.m[3] * d.h * 0.5 + d.m[5], 100 * d.opacity] })));
    };
    // The square is staged by itself: another length, and the picture moves another way.
    ad.times = { "1x1": { length: 4, loop: 0 } };
    ad.layers[1].own = { "1x1": { start: 0, end: 4, fadeIn: 0, fadeOut: 0, clips: [clip({ kind: "slide", to: [0, 0.3], start: 1, end: 2 })] } };
    ad.layers[0].own = { "1x1": { start: 2, end: 4, fadeIn: 0, fadeOut: 0, clips: [] } };
    ad.layers[2].own = { "1x1": { start: 0, end: 4, fadeIn: 0, fadeOut: 0, clips: [] } };
    const a = previewShape(ad, "16x9"), b = previewShape(ad, "1x1");
    const game = { version: 1, items: { wide: a.file.items[a.item], square: b.file.items[b.item] }, sequences: [...a.file.sequences, ...b.file.sequences], parts: { "own|x.png": { texture: 0, x: 0, y: 0, w: 120, h: 80 } }, textures: ["x.xbm"], fonts: [], light: [1, 0, 0] };
    const { ad: own, cuts, left } = copyAd(game, "Mine", [{ id: "16x9", item: "wide" }, { id: "1x1", item: "square" }], "16x9", () => ({ w: 60, h: 60 }), "m_");
    assert.deepEqual([own.name, own.shape, own.shapes, own.length, own.light, own.background.map((n) => +n.toFixed(3))], ["Mine", "16x9", ["16x9", "1x1"], 6, [1, 0, 0], [0, 0, 0.2]]);
    assert.deepEqual(own.layers.map((l) => l.kind), ["text", "picture", "box"]);
    assert.equal(own.layers[0].text, "HI");
    assert.deepEqual([cuts.length, cuts[0].draw.what, cuts[0].draw.part, cuts[0].file === own.layers[1].file, cuts[0].file.startsWith("m_"), left], [1, "part", "own|x.png", true, true, []]);
    assert.deepEqual([own.times, own.layers.map((l) => Object.keys(l.own)), own.layers[1].own["1x1"].clips.map((c) => c.kind)], [{ "1x1": { length: 4, loop: 0 } }, [["1x1"], ["1x1"], ["1x1"]], ["slide"]], "one layer in both shapes, with a time in each");
    for (const [shape, t] of [["16x9", 0.5], ["16x9", 1.5], ["16x9", 2.5], ["16x9", 3.5], ["16x9", 5.5], ["1x1", 0.5], ["1x1", 1.5], ["1x1", 3]]) {
      const x = show(ad, shape)(t), y = show(own, shape)(t);
      assert.deepEqual(y.map((d) => d.kind), x.map((d) => d.kind), `${shape} at ${t}`);
      for (const [i, d] of x.entries()) if (d.kind !== "text") for (const [k, v] of d.all.entries()) assert.ok(Math.abs(v - y[i].all[k]) < 3, `${d.kind} ${k} at ${t}: ${v} and ${y[i].all[k]}`);
    }
  });

  await check("ad editor: in a copy, wipes that stand still are cut into the picture and the one that moves stays a clip", () => {
    const { copyAd } = require("../dist/adCopy.js"), { drawCut } = require("../dist/adCuts.js"), { previewShape } = require("../dist/adPreview.js");
    const layer = (clips) => ({ id: "p", name: "p", kind: "picture", file: "x.png", start: 0, end: 6, fadeIn: 0, fadeOut: 0, opacity: 1, color: [1, 1, 1], place: { x: 500, y: 300, w: 100, h: 50, turn: 0 }, clips });
    const sheet = { width: 100, height: 50, data: new Uint8Array(100 * 50 * 4).fill(255) };
    const copy = (still, clips = []) => {
      const { file, item } = previewShape({ version: 1, name: "a", length: 6, loop: 0, shape: "16x9", shapes: ["16x9"], background: [0, 0, 0], light: [1, 1, 1], layers: [layer(clips)] }, "16x9"), root = structuredClone(file.items[item].root);
      const find = (w) => (JSON.stringify(w.texturePart ?? "").includes("x.png") ? w : Object.values(w).flatMap((v) => (v && typeof v === "object" ? [find(v)] : [])).find(Boolean));
      const image = find(root);
      image.effects = [...(image.effects ?? []), ...still.map(([angle, transition], i) => ({ $type: "inkLinearWipeEffect", effectName: `still${i}`, angle, transition, isEnabled: 1 }))];
      const { ad, cuts, left } = copyAd({ version: 1, items: { one: { ...file.items[item], root } }, sequences: file.sequences, parts: { "own|x.png": { texture: 0, x: 0, y: 0, w: 100, h: 50 } }, textures: ["x.xbm"], fonts: [], light: [1, 1, 1] }, "Mine", [{ id: "16x9", item: "one" }], "16x9", () => ({ w: 1, h: 1 }));
      const px = drawCut({ cut: cuts[0], parts: { "own|x.png": { texture: 0, x: 0, y: 0, w: 100, h: 50, from: "s" } } }, () => sheet), seen = (x, y) => px.data[(y * 100 + x) * 4 + 3];
      return { wipes: ad.layers[0].clips.filter((c) => c.kind === "wipe").map((c) => c.angle), masks: cuts[0].masks?.length ?? 0, left, seen };
    };
    // Right of a quarter, and left of two thirds named from the other side.
    const two = copy([[90, 0.25], [270, 0.66]]);
    assert.deepEqual([two.wipes, two.masks, two.left], [[], 2, []]);
    assert.deepEqual([two.seen(23, 20), two.seen(27, 20), two.seen(64, 20), two.seen(68, 20)], [0, 255, 255, 0]);
    const down = copy([[0, 0.5], [90, 0.5]]);
    assert.deepEqual([down.seen(75, 10), down.seen(25, 40), down.seen(75, 40)], [0, 0, 255], "one down, one to the right");
    const slanted = copy([[45, 0.5], [90, 0.1]]);
    assert.deepEqual([slanted.seen(30, 10), slanted.seen(70, 40)], [0, 255]);
    const one = copy([[90, 0.25]]);
    assert.deepEqual([one.wipes, one.masks, one.left], [[90], 0, []], "one alone stays a wipe that can be changed");
    const moving = copy([[90, 0.25]], [{ id: "w", kind: "wipe", to: 0, start: 1, end: 3, ease: "linear", angle: 0 }]);
    assert.deepEqual([moving.wipes.every((a) => a === 0) && moving.wipes.length > 0, moving.masks, moving.left], [true, 1, []]);
  });

  await check("ad editor: a shape with its own time changes by itself, and what a layer looks like changes in all", () => {
    const { adIn, changeIn, setOwnTime, lengthIn } = require("../dist/ads.js"), ap = require("../dist/adProject.js"), dir = fs.mkdtempSync(path.join(tmp, "owntime-"));
    const cleanAd = (ad) => ap.readAd(dir, ap.addAd(dir, "Own Time", ad)).ad;
    const place = { x: 500, y: 300, w: 100, h: 100, turn: 0 }, clips = [{ id: "c1", kind: "turn", to: 90, start: 1, end: 2, ease: "smooth" }];
    const ad = cleanAd({ name: "a", length: 6, shape: "16x9", shapes: ["16x9", "1x1", "4x3"], layers: [{ id: "a", kind: "box", place, end: 6, clips, hidden: true }, { id: "b", kind: "box", place, end: 6 }] }), old = structuredClone(ad);
    setOwnTime(ad, "16x9", true);
    assert.deepEqual(ad, old, "the ad's own shape is the one the others follow");
    setOwnTime(ad, "1x1", true);
    changeIn(ad, "1x1", (v) => {
      v.length = 9;
      Object.assign(v.layers[0], { end: 9, clips: [], opacity: 0.5 });
      delete v.layers[0].hidden;
    });
    assert.deepEqual([ad.length, lengthIn(ad, "1x1"), ad.layers[0].clips.length, ad.layers[0].opacity, "hidden" in ad.layers[0], ad.layers[0].own["1x1"].end], [6, 9, 1, 0.5, false, 9]);
    assert.deepEqual([adIn(ad, "4x3").layers[0].clips.length, adIn(ad, "1x1").layers[0].clips.length, "own" in adIn(ad, "1x1").layers[0]], [1, 0, false]);
    // A new layer follows the ad's own shape, to the end of each; taken out in one shape it is gone in all.
    changeIn(ad, "1x1", (v) => (v.layers = [{ ...v.layers[1], id: "n", end: 6, clips }, v.layers[0]]));
    assert.deepEqual([ad.layers.map((l) => l.id), adIn(ad, "1x1").layers[0].end, adIn(ad, "16x9").layers[0].end], [["n", "a"], 9, 6]);
    changeIn(ad, "16x9", (v) => (v.layers[1].clips = []));
    assert.deepEqual([ad.layers[1].clips, ad.layers[1].own["1x1"].end, cleanAd(JSON.parse(JSON.stringify(ad)))], [[], 9, ad], "the file gives back what was kept");
    const bad = cleanAd({ ...ad, times: { "16x9": { length: 3 }, "1x1": { length: 1e9, loop: 1e9 }, "4x3": { length: "x" }, nope: { length: 2 } } });
    assert.deepEqual(bad.times, { "1x1": { length: 120, loop: 60 } });
    setOwnTime(ad, "1x1", false);
    assert.ok(!ad.times && ad.layers.every((l) => !l.own));
  });

  await check("ad editor: a copy's pictures are cut exactly, mirrored, masked and drawn", () => {
    const { drawCut, cleanCuts } = require("../dist/adCuts.js"), sheet = { width: 8, height: 4, data: new Uint8Array(8 * 4 * 4) };
    for (let i = 0; i < 32; i++) sheet.data.set([i * 8, 255 - i * 8, 7, i % 8 < 4 ? 255 : 0], i * 4);
    const parts = { a: { texture: 0, x: 2, y: 1, w: 3, h: 2, from: "s" }, whole: { texture: 0, x: 0, y: 0, w: 8, h: 4, from: "s" } }, draw = (cut) => drawCut({ cut: { file: "x.png", ...cut }, parts }, () => sheet), px = (p, x, y) => [...p.data.subarray((y * p.width + x) * 4, (y * p.width + x) * 4 + 4)];
    const plain = draw({ w: 3, h: 2, draw: { what: "part", part: "a" } });
    assert.deepEqual([px(plain, 0, 0), px(plain, 1, 1)], [[80, 175, 7, 255], [152, 103, 7, 255]], "pixel for pixel");
    assert.deepEqual(px(draw({ w: 3, h: 2, flip: [true, true], draw: { what: "part", part: "a" } }), 2, 1), [80, 175, 7, 255]);
    const half = draw({ w: 8, h: 4, draw: { what: "full" }, masks: [{ to: [1, 0, 0, 1, 0, 0], part: "whole" }] }), other = draw({ w: 8, h: 4, draw: { what: "full" }, masks: [{ to: [1, 0, 0, 1, 0, 0], part: "whole", invert: true }] });
    assert.deepEqual([px(half, 1, 1)[3], px(half, 6, 1)[3], px(other, 1, 1)[3], px(other, 6, 1)[3]], [255, 0, 0, 255]);
    const circle = draw({ w: 40, h: 40, draw: { what: "circle" } }), area = circle.data.filter((_, i) => i % 4 === 3).reduce((n, v) => n + v / 255, 0);
    assert.ok(Math.abs(area / 1600 - Math.PI / 4) < 0.005 && px(circle, 0, 0)[3] === 0 && px(circle, 20, 20)[3] === 255);
    const border = draw({ w: 20, h: 10, draw: { what: "border", thickness: 2, box: [20, 10] } });
    assert.deepEqual([px(border, 1, 5)[3], px(border, 2, 5)[3], px(border, 10, 8)[3]], [255, 0, 255]);
    const fade = draw({ w: 100, h: 1, draw: { what: "gradient", from: [1, 1, 1, 0], to: [1, 1, 1, 1], angle: 90 } });
    assert.ok(px(fade, 0, 0)[3] < 3 && Math.abs(px(fade, 50, 0)[3] - 128) < 3 && px(fade, 99, 0)[3] > 252);
    const ok = { file: "a.png", w: 9, h: 9, draw: { what: "part", part: "a" } }, clean = (list) => cleanCuts(list, (f) => /^[a-z]+\.png$/.test(f), (k) => Object.hasOwn(parts, k));
    assert.deepEqual(clean([ok, { ...ok, file: "..\\a.png" }, { ...ok, draw: { what: "part", part: "constructor" } }, { ...ok, draw: { what: "run" } }, { ...ok, w: 1e9, masks: [{ to: [1, 2] }, { to: [1, 0, 0, 1, 0, 0], part: "gone" }] }, null]), [ok, { ...ok, w: 4096 }]);
  });

  await check("startup editor: a card's pictures get a sheet of their own, as sharp as a 4K screen shows them, and its moves reach the game's file", async () => {
    const sp = require("../dist/startupProject.js"), { PNG } = require("pngjs"), dir = path.join(tmp, "startcard"), at = (...p) => path.join(dir, "source", ...p);
    fs.mkdirSync(at("raw", "startup"), { recursive: true });
    const png = new PNG({ width: 3000, height: 1000 });
    png.data.fill(200);
    fs.writeFileSync(at("raw", "startup", "logo.png"), PNG.sync.write(png));
    const jobs = [], game = gameFiles();
    const tools = {
      cache: path.join(tmp, "startcache"),
      paint: async (j) => void jobs.push(j),
      bridge: { toJson: async (p) => ({ json: p === sp.StartWidget ? game.widget : game.anim }), fromJson: async (f, { json }) => fs.writeFileSync(f, json), importFile: async (from, raw, archive) => fs.writeFileSync(path.join(archive, path.relative(raw, from).replace(/\.png$/, ".xbm")), "xbm") },
    };
    const picture = { id: "p", name: "", kind: "picture", file: "logo.png", color: [1, 1, 1], opacity: 1, place: { x: 512, y: 288, w: 300, h: 100, turn: 0 }, start: 0, end: 4, fadeIn: 0, fadeOut: 0, clips: [{ id: "g", kind: "grow", to: [1.5, 1.5], start: 0, end: 2, ease: "linear" }] };
    const card = { version: 1, name: "Team", length: 4, loop: 2, times: { "9x16": { length: 3, loop: 0 } }, shape: "9x16", shapes: ["9x16", "1x1"], background: [0, 0, 0], light: [1, 1, 1], layers: [{ ...picture, not: ["16x9"], places: { "1x1": picture.place } }] };
    sp.writeSetup(dir, { version: 1, made: [], rows: [{ kind: "card", id: "team", name: "Team", card }, ...sp.firstRows()] });
    const setup = sp.readSetup(dir), own = setup.rows[0].card;
    assert.deepEqual([own.shape, own.shapes, own.loop, own.times, own.layers[0].not, own.layers[0].places, own.layers[0].clips.length], ["16x9", ["16x9"], 0, undefined, undefined, undefined, 1], "a card has one shape and plays once");
    const done = await sp.applyStartup(tools, dir, "My Mod", setup);
    assert.deepEqual(done.made.map((m) => m.path), ["my_mod\\startup\\team.xbm", "my_mod\\startup\\team_1080p.xbm", "my_mod\\startup\\team_720p.xbm", "my_mod\\startup\\team.inkatlas", sp.StartWidget, sp.StartAnim]);
    // 300 across, grown by half, on a screen of 3840 instead of 1024.
    assert.deepEqual(jobs[0].pictures.map((p) => [p.file, p.width, p.height]), [["logo.png", 1688, 563]]);
    assert.ok(!fs.readdirSync(tools.cache).length, "the working folder is gone");
    const root = JSON.parse(fs.readFileSync(at("archive", ...sp.StartWidget.split("\\")), "utf8")).Data.RootChunk;
    const image = root.libraryItems[0].package.Data.File.RootChunk.rootWidget.Data.children.Data.children[0].Data.children.Data.children[0].Data.children.Data.children[0].Data;
    assert.deepEqual([image.textureAtlas.DepotPath.$value, image.texturePart.$value, image.size.X], ["my_mod\\startup\\team.inkatlas", "picture_1", 1125]);
    assert.ok(root.externalDependenciesForInternalItems.some((r) => r.DepotPath.$value === "my_mod\\startup\\team.inkatlas"));
    assert.deepEqual(seq(fs.readFileSync(at("archive", ...sp.StartAnim.split("\\")), "utf8"), "logo_train").flatMap((t) => t.steps.filter((x) => x[0] === "Scale").map((x) => [x[1], x[2]])), [[0, 2], [2, 2]], "it grows, then stands");
    // Switched off, its pictures leave the archive and stay in raw.
    const off = await sp.applyStartup(tools, dir, "My Mod", { ...done, rows: done.rows.map((r) => (r.kind === "card" ? { ...r, off: true } : r)) });
    assert.deepEqual([off.made.map((m) => m.path), fs.existsSync(at("archive", "my_mod")), fs.existsSync(at("raw", "startup", "logo.png"))], [[sp.StartAnim], false, true]);
  });

  await check("startup editor: the menu's video goes into the project with a script of the mod's own, and no game file", async () => {
    const sp = require("../dist/startupProject.js"), sm = require("../dist/startupMenu.js"), dir = path.join(tmp, "startmenu"), at = (...p) => path.join(dir, "source", ...p);
    fs.mkdirSync(at("archive"), { recursive: true });
    const head = Buffer.alloc(200, 7);
    head.write("KB2n");
    for (const [o, n] of [[8, 90], [20, 1440], [24, 1080], [28, 30], [32, 1], [40, 0]]) head.writeUInt32LE(n, o);
    fs.writeFileSync(path.join(tmp, "Night Drive.bk2"), head);
    const played = sp.firstRows().map((r) => ({ ...r, skip: false }));
    const menu = await sp.addMenuVideo(dir, { rows: played }, path.join(tmp, "Night Drive.bk2"));
    assert.deepEqual(menu, { id: "night_drive", name: "Night Drive", length: 3, w: 1440, h: 1080, strength: 0.7 });
    assert.deepEqual([sm.menuSize(menu), sm.menuSize({ ...menu, fit: true })], [[3840, 2880], [2880, 2160]], "over the whole screen, or whole inside it");
    assert.deepEqual([sm.menuVideoSize({ w: 7680, h: 4320 }), sm.menuVideoSize({ w: 1920, h: 1080 })], [{ size: [3840, 2160] }, {}]);
    // Nothing is read of the game when only the menu changes.
    const bridge = { toJson: async () => assert.fail("reads the game"), fromJson: async () => assert.fail("writes the game's file") };
    let setup = { ...sp.emptySetup(), rows: played, menu };
    sp.writeSetup(dir, setup);
    assert.deepEqual(sp.readSetup(dir), setup);
    setup = await sp.applyStartup({ bridge }, dir, "My Mod", setup);
    const script = "r6\\scripts\\my_mod\\startup_menu.reds";
    assert.deepEqual(setup.made.map((m) => [m.path, m.in]), [["my_mod\\startup\\night_drive.bk2", undefined], [script, "resources"]]);
    const text = fs.readFileSync(at("resources", ...script.split("\\")), "utf8");
    for (const has of ["module EdgeStartup.my_mod\n", 'SetVideoPath(r"my_mod\\\\startup\\\\night_drive.bk2")', "Vector2(3840.0, 2880.0)", "SetOpacity(0.7)", 'n"my_mod_menu_video"']) assert.ok(text.includes(has), has);
    assert.match(sm.menuScript("2077_mod", { video: "a.bk2", atlas: "", part: () => "" }, { menu }), /module EdgeStartup\.m_2077_mod\n/, "a module's name cannot begin with a number");
    assert.ok(!/inkImage|ChangePanel|ChangeLogo/.test(text), "only what was changed");
    assert.deepEqual([setup.applied === sp.listKey({ rows: played, menu }), sp.listKey({ rows: played, menu }) === sp.listKey({ rows: played })], [true, false]);
    assert.deepEqual(sp.foreign(dir, "My Mod", setup), []);
    fs.appendFileSync(at("resources", ...script.split("\\")), "// mine");
    assert.deepEqual(sp.foreign(dir, "My Mod", setup), [script]);
    // Another one keeps the strength, and has a name of its own.
    const other = await sp.addMenuVideo(dir, { rows: played, menu: { ...menu, strength: 1, fit: true } }, path.join(tmp, "Night Drive.bk2"));
    assert.deepEqual([other.id, other.strength, other.fit], ["night_drive_2", 1, true]);
    // Taken out: its files go, and the video stays in raw.
    setup = await sp.applyStartup({ bridge }, dir, "My Mod", { ...setup, menu });
    const back = await sp.applyStartup({ bridge }, dir, "My Mod", { version: 1, rows: played, made: setup.made });
    assert.deepEqual([back.made, fs.existsSync(at("resources", "r6")), fs.existsSync(at("archive", "my_mod")), fs.existsSync(at("raw", "startup", "night_drive.bk2"))], [[], false, false, true]);
    // From somebody else: no row's file, no strange numbers.
    assert.equal(sp.cleanMenu({ ...menu, id: "..\\x" }, []), undefined);
    assert.equal(sp.cleanMenu({ ...menu, w: 0 }, []), undefined);
    assert.equal(sp.cleanMenu(menu, [{ kind: "video", id: "night_drive", name: "", length: 1 }]), undefined);
    assert.equal(sp.cleanMenu({ ...menu, strength: 9 }, []).strength, 0.7);
  });

  await check("startup editor: the menu's panel and logo are hidden or changed by the script, their pictures on one sheet, and the preview shows the same", async () => {
    const sp = require("../dist/startupProject.js"), sm = require("../dist/startupMenu.js"), { PNG } = require("pngjs"), dir = path.join(tmp, "startlook"), at = (...p) => path.join(dir, "source", ...p);
    fs.mkdirSync(at("raw", "startup"), { recursive: true });
    for (const [f, width, height] of [["band.png", 500, 1000], ["name.png", 2000, 500]]) fs.writeFileSync(at("raw", "startup", f), PNG.sync.write(new PNG({ width, height })));
    const jobs = [], tools = {
      cache: path.join(tmp, "lookcache"),
      paint: async (j) => void jobs.push(j),
      bridge: { toJson: async () => assert.fail("reads the game"), fromJson: async (f, { json }) => fs.writeFileSync(f, json), importFile: async (from, raw, archive) => fs.writeFileSync(path.join(archive, path.relative(raw, from).replace(/\.png$/, ".xbm")), "xbm") },
    };
    assert.deepEqual([sm.partPlace("panel", 500, 1000), sm.partPlace("panel", 1920, 1080), sm.partPlace("logo", 2000, 500)], [{ x: 735, y: 1080, size: 1080 }, { x: 1920, y: 1080, size: 3840 }, { x: 735, y: 540, size: 1050 }]);
    const picture = (part, file, w, h) => ({ kind: "picture", file, name: file, w, h, ...sm.partPlace(part, w, h) }), panel = picture("panel", "band.png", 500, 1000), logo = picture("logo", "name.png", 2000, 500);
    const played = sp.firstRows().map((r) => ({ ...r, skip: false })), files = ["my_mod\\startup\\menu\\pictures.xbm", "my_mod\\startup\\menu\\pictures_1080p.xbm", "my_mod\\startup\\menu\\pictures_720p.xbm", "my_mod\\startup\\menu\\pictures.inkatlas", "r6\\scripts\\my_mod\\startup_menu.reds"];
    sp.writeSetup(dir, { ...sp.emptySetup(), rows: played, panel, logo });
    let setup = sp.readSetup(dir);
    assert.deepEqual([setup.panel, setup.logo], [panel, logo]);
    setup = await sp.applyStartup(tools, dir, "My Mod", setup);
    assert.deepEqual(setup.made.map((m) => m.path), files);
    assert.deepEqual([setup.applied === sp.listKey(setup), sp.foreign(dir, "My Mod", setup)], [true, []]);
    assert.deepEqual(jobs[0].pictures.map((p) => [p.file, p.width, p.height]).sort(), [["band.png", 500, 1000], ["name.png", 1050, 263]], "never larger than it is, nor than it is drawn");
    const script = () => fs.readFileSync(at("resources", "r6", "scripts", "my_mod", "startup_menu.reds"), "utf8"), text = script();
    for (const has of ['BoxFor(menu, n"bg2")', 'FindPart(menu, n"delete--frlr")', "Vector2(735.0, 1080.0), Vector2(1080.0, 2160.0)", "Vector2(735.0, 540.0), Vector2(1050.0, 262.5)", 'SetAtlasResource(r"my_mod\\\\startup\\\\menu\\\\pictures.inkatlas")', 'n"picture_1"', 'n"picture_2"']) assert.ok(text.includes(has), has);
    assert.ok(!/inkVideo|backgroundContainer/.test(text), "the newest save's picture stays without a video of ours");
    // Hidden: no sheet, and nothing is put there.
    setup = await sp.applyStartup(tools, dir, "My Mod", { ...setup, panel: { kind: "none" }, logo: undefined });
    assert.deepEqual([setup.made.map((m) => m.path), "logo" in setup, fs.existsSync(at("archive", "my_mod"))], [[files[4]], false, false]);
    assert.ok(script().includes('HidePart(menu, n"bg2")') && !/PutPicture|BoxFor|ChangeLogo/.test(script()));
    setup = await sp.applyStartup(tools, dir, "My Mod", { ...setup, panel: undefined });
    assert.deepEqual([setup.made, fs.existsSync(at("resources")) && fs.existsSync(at("resources", "r6")), fs.existsSync(at("raw", "startup", "band.png"))], [[], false, true]);
    // From somebody else.
    assert.deepEqual([sp.cleanPart("logo", { ...logo, file: "..\\x.png" }), sp.cleanPart("logo", { kind: "x" }), sp.cleanPart("logo", { ...logo, x: 1e9, size: -1, y: 100 })], [undefined, undefined, { ...logo, y: 100 }]);
    // The preview: the game's parts go, and ours stand where the script puts them.
    const node = (name, children) => ({ name, visible: 1, layout: {}, ...(children ? { children: { children } } : {}) });
    const game = { parts: {}, items: { Root: { root: node("Root", ["bganim", "shadowBlob", "bgmain", "bg2"].map((n) => node(n)).concat(node("Logo_Base", [node("logo"), node("fullbg")]), node("logoDist6"), node("mainListVert", []), node("textCode2"))) } } };
    const names = (mine) => { const walk = (t) => t.children ? [t.name, ...t.children.children.flatMap(walk)] : [t.name]; return walk(sm.menuPicture(game, mine).items.menu.root).slice(1).join(" "); };
    assert.equal(names({}), "shadowBlob bgmain bg2 Logo_Base logo fullbg logoDist6 mainListVert textCode2");
    assert.equal(names({ panel, logo }), "shadowBlob menu_panel Logo_Base menu_logo mainListVert");
    assert.equal(names({ panel: { kind: "none" } }), "shadowBlob Logo_Base logo logoDist6 mainListVert");
    assert.equal(names({ logo: { kind: "none" }, menu: { id: "a", w: 16, h: 9, strength: 0.7 } }), "menu_video shadowBlob bgmain bg2 Logo_Base fullbg mainListVert textCode2");
  });

  await check("startup editor: a list from somebody else is cleaned, and its files cannot lead out of the project", () => {
    const sp = require("../dist/startupProject.js"), dir = path.join(tmp, "startbad");
    fs.mkdirSync(path.join(dir, "source"), { recursive: true });
    const file = path.join(dir, "outside.txt");
    fs.writeFileSync(file, "keep");
    fs.writeFileSync(sp.startupFile(dir), JSON.stringify({ version: 1, rows: [{ kind: "video", id: "..\\..\\x", length: 2 }, { kind: "video", id: "ok", length: 1e9 }, { kind: "card", id: "c", card: { version: 1 } }, { kind: "game", part: "warning", skip: false }, { kind: "game", part: "nothing" }, null, 5], made: [{ path: "..\\..\\outside.txt", hash: "x" }, { path: "base\\a.bk2", hash: "y" }] }));
    const setup = sp.readSetup(dir);
    assert.deepEqual(setup.rows, [{ kind: "game", part: "logos", skip: true }, { kind: "game", part: "warning", skip: false }, { kind: "game", part: "trailer", skip: true }]);
    assert.deepEqual(setup.made.map((m) => m.path), ["base\\a.bk2"]);
    fs.writeFileSync(sp.startupFile(dir), '{"version":2}');
    assert.throws(() => sp.readSetup(dir), /another version/);
  });
}

{
  const rest = require("../dist/bridgeRest.js");
  const p = (pid, mb, exe, parent) => ({ pid, mb, exe, parent });
  const code = "Code", store = "C:\\g\\edgemodders.redcode-cyberpunk\\bridge\\0.25.0\\REDbridge.exe";
  const before = [p(1, 1126, store, code), p(2, 1100, store, code), p(3, 900, "C:\\g\\edgemodders.edgedeck\\bridge\\REDbridge.exe", code), p(4, 1200, store, "node"), p(5, 1269, store, "REDnode-overlay"), p(6, 1900, store, "node")];

  await check("stop REDbridge: the message counts what was freed, says who uses theirs and who did not answer", () => {
    assert.deepEqual(before.map(rest.ownerOf), ["editor windows", "editor windows", "EDGEdeck", "assistants", "REDnode", "assistants"]);
    const text = rest.freeText({ before, answers: [{ pid: 1, tool: "REDcode", where: "MyMod", result: "freed" }, { pid: 2, tool: "REDcode", where: "Other", result: "documents" }, { pid: 6, tool: "REDcode", where: "assistant", result: "freed" }] });
    assert.equal(text, '2 REDbridges stopped, 3.0 GB freed. Each starts again by itself when it is needed. In use in "Other": game files open. 3 more did not answer (3.3 GB): 1 of EDGEdeck, 1 of assistants, 1 of REDnode. They belong to other tools or older versions.');
    assert.equal(rest.freeText({ before: [], answers: [] }), "No REDbridge is running.");
    assert.equal(rest.freeText({ before: before.slice(0, 1), answers: [{ pid: 1, tool: "REDcode", result: "busy" }] }), "No REDbridge was stopped. In use in a window with no folder: working.");
    assert.deepEqual(rest.readProcesses("12\t1100\tC:\\a\\REDbridge.exe\r\n13\t\t\r\nlisted\r\nparent\t12\tCode\r\nparent\t99\tnode\r\nrubbish\r\n"), [p(12, 1100, "C:\\a\\REDbridge.exe", "Code"), p(13, 0, "", "")]);
  });

  await check("stop REDbridge: a request reaches a window that has one, which keeps it while it works", async () => {
    const was = process.env.LOCALAPPDATA;
    process.env.LOCALAPPDATA = path.join(tmp, "rest");
    const asked = [];
    const fake = (pid, result) => ({ pid, free: (quiet) => (asked.push([pid, quiet]), result) });
    const windows = [rest.answerFree(() => fake(70001, "freed"), () => "One"), rest.answerFree(() => fake(70002, "busy"), () => undefined), rest.answerFree(() => fake(undefined, "freed"), () => "asleep"), rest.answerFree(() => undefined, () => "none")];
    try {
      const { answers } = await rest.askFree(900);
      assert.deepEqual(answers.sort((a, b) => a.pid - b.pid), [{ pid: 70001, tool: "REDcode", where: "One", result: "freed" }, { pid: 70002, tool: "REDcode", result: "busy" }]);
      assert.deepEqual(asked.sort(), [[70001, 0], [70002, 0]], "the asking process's own may go straight after a call");
      assert.deepEqual(fs.readdirSync(path.join(tmp, "rest", "REDcode", "free")), [], "the answers are cleared away");
    } finally {
      for (const w of windows) w.dispose();
      process.env.LOCALAPPDATA = was;
    }
  });
}

{
  const { heldBack, HeldParts } = require("../dist/held.js");
  await check("held back: a release leaves the named parts out, a development window shows them unless it is asked not to", () => {
    const m = { redcode: { heldBack: ["newPerk", "gone", "menuMusic"] } };
    assert.deepEqual(heldBack(m, false, {}), ["newPerk", "menuMusic"], "a name no page knows is nothing");
    assert.deepEqual(heldBack(m, true, {}), []);
    assert.deepEqual(heldBack(m, true, { REDCODE_HELD: "1" }), ["newPerk", "menuMusic"]);
    assert.deepEqual(heldBack({}, false, {}), []);
    assert.deepEqual(heldBack(undefined, false, {}), []);
  });
  await check("held back: package.json names only parts there are, and a page asks for each", () => {
    const here = fileURLToPath(new URL("..", import.meta.url)), web = path.join(here, "webview");
    const named = JSON.parse(fs.readFileSync(path.join(here, "package.json"), "utf8")).redcode.heldBack ?? [];
    assert.deepEqual(named.filter((p) => !HeldParts.includes(p)), []);
    const pages = fs.readdirSync(web).filter((f) => f.endsWith(".ts")).map((f) => fs.readFileSync(path.join(web, f), "utf8")).join("\n");
    for (const p of HeldParts) assert.ok(pages.includes(`isHeld("${p}")`), p);
  });
}

fs.rmSync(tmp, { recursive: true, force: true });
process.send({ passed, failed: failures.length, seen }, () => process.exit(failures.length ? 1 : 0));
