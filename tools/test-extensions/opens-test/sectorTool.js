// The sector view's test tool (REDcode issue #35, docs/design/sector-plugins.md, P1 to P3): it draws places, an area,
// a box, a camera shot and chairs over a rest area of Corpo Plaza, gives the sector's own benches a look, says what the
// modder picks, and moves and reads the camera and the selection. Its things can be dragged by handles, and it asks for places.
const vscode = require("vscode");

const Sector = "base\\worlds\\03_night_city\\_compiled\\default\\exterior_-22_7_0_0.streamingsector";
/** A bench spot of that rest area, by the end of its NodeRef, as a quest names one. */
const Bench = "#corpo_plaza_rest_area_01_bench_ws_009";
const Floor = 8.96;
const at = (x, y, z = Floor) => ({ x, y, z });

const places = () => ({
  title: "Rest Area",
  colour: "#ffcc33",
  items: [
    { kind: "point", id: "meet", label: "Meet the fixer", position: at(-1346, 452), yaw: 90, handles: ["move", "turn"] },
    { kind: "point", id: "wait", label: "V waits here", position: at(-1348, 455), yaw: 180, shape: "ring", colour: "#19f3ff" },
    { kind: "volume", id: "area", label: "Talk area", outline: [at(-1343, 450), at(-1343, 456), at(-1349, 458), at(-1349, 450)], height: 2.5, handles: ["move", "turn", "scale"] },
    { kind: "box", id: "crate", label: "Crate", position: at(-1345, 455, Floor + 0.5), size: at(1, 1.6, 1), yaw: 30, colour: "#ff6688", handles: ["move", "turn", "scale"] },
  ],
});
const Shot = { position: at(-1340.5, 447.5, Floor + 1.7), yaw: 50, pitch: -6 };
const shots = () => ({ title: "Shots", unsaved: true, items: [{ kind: "frustum", id: "shot1", label: "Shot 1", ...Shot, fov: 40, length: 4, handles: ["move", "turn"] }] });
/** 5,000 small boxes over the street, for how the view holds up. */
const many = () => ({ title: "5,000 Boxes", items: Array.from({ length: 5000 }, (_, i) => ({ kind: "box", id: `b${i}`, position: at(-1380 + (i % 100), 420 + Math.floor(i / 100), 30), size: at(0.5, 0.5, 0.5), handles: ["move", "turn", "scale"] })) });

const Chair = "base\\environment\\decoration\\furniture\\office\\corpo_office_chair\\corpo_office_chair_a.mesh";
const chair = (id, x, y, more = {}) => ({ kind: "mesh", id, label: id, mesh: Chair, position: at(x, y), handles: ["move", "turn", "scale"], ...more });
/** Three chairs, and one whose file is not there. */
const scene = () => ({ title: "Scene", items: [chair("Plain chair", -1346, 454), chair("Orange chair", -1346, 452.5, { yaw: 90, colour: "#ff8800" }), chair("Big chair", -1343, 455.5, { yaw: 200, scale: 2 }), chair("Missing chair", -1344, 451, { mesh: "C:\\no\\such\\chair.glb" })] });
/** The rest area's own things: a bench see-through, the other green, the bin gone, and one that is not what it was. */
const looks = () => ({ title: "Looks", items: [], nodes: [{ entry: 68, look: "ghost" }, { entry: 67, look: "highlight", colour: "#33ff66" }, { entry: 66, look: "hide" }, { entry: 70, look: "hide", mesh: "base\\another\\thing.mesh" }] });
const chairs = () => ({ title: "5,000 Chairs", items: Array.from({ length: 5000 }, (_, i) => ({ kind: "mesh", id: `c${i}`, mesh: Chair, position: at(-1400 + (i % 100) * 1.2, 420 + Math.floor(i / 100) * 1.2, 30), yaw: (i * 37) % 360, handles: ["move", "turn", "scale"] })) });

let tool;
let shotCount = 1;
let markCount = 0;
/** The last place of each thing the modder dragged, for Put the Last One Back. */
let before;
const numbers = (p) => [p.x, p.y, p.z].map((n) => n.toFixed(2)).join(", ");
/** What the tool heard, newest last, for a script to read. */
const heard = [];

function sectorTool(redcode) {
  const say = (text) => void vscode.window.showInformationMessage(`Opens Test: ${text}`);
  const guard = (run) => async () => {
    try {
      await run();
    } catch (e) {
      void vscode.window.showErrorMessage(`Opens Test: ${e instanceof Error ? e.message : String(e)}`);
    }
  };
  const register = async () => {
    const api = await redcode();
    if (!api?.sectorView) throw new Error("this REDcode has no sectorView");
    if (tool) return tool;
    tool = api.sectorView.register({ name: "Opens Test" });
    tool.onDidOpenView((v) => heard.push({ open: v.sector }));
    tool.onDidCloseView((v) => heard.push({ close: v.sector }));
    tool.onDidToggleOverlay((e) => heard.push({ overlay: e.overlay, visible: e.visible }));
    tool.onDidChangeSelection((e) => {
      heard.push({ selected: e.count });
      vscode.window.setStatusBarMessage(`Opens Test: ${e.count} selected`, 8000);
    });
    tool.onDidMoveItems((e) => {
      heard.push({ move: e.phase, mode: e.mode, items: e.items });
      if (e.phase === "start") before = e.items;
      const first = e.items[0];
      if (e.phase === "step") return void vscode.window.setStatusBarMessage(`Opens Test: ${first.item.id} on its way`, 2000);
      if (e.phase === "cancel") return say(`${first.item.id} is back where it was`);
      if (e.phase === "end") say(`${e.items.map((x) => x.item.id).join(", ")}: ${e.mode} done. ${JSON.stringify({ ...first.item, kind: undefined, id: undefined, label: undefined, handles: undefined, colour: undefined, mesh: undefined })}`);
    });
    tool.onDidPick((e) => {
      heard.push({ pick: e.thing });
      const t = e.thing;
      if (!t) return void vscode.window.setStatusBarMessage("Opens Test: nothing picked", 8000);
      if (t.kind === "item") return say(t.tool === "edgemodders.opens-test" ? `you picked ${t.item} of my ${t.overlay}` : `you picked ${t.item} of ${t.tool}'s ${t.overlay}`);
      say(`you picked entry ${t.entry}${t.copy === undefined ? "" : `, copy ${t.copy}`}: ${(t.mesh ?? t.class ?? "").split("\\").pop()}`);
    });
    return tool;
  };
  const draw = guard(async () => {
    const view = await (await register()).open(Sector);
    view.setOverlay("places", places());
    view.setOverlay("shots", shots());
    await view.show({ overlay: "places" });
  });
  const actions = guard(async () => {
    const view = tool?.views.find((v) => v.sector.toLowerCase() === Sector);
    if (!view) throw new Error("run Opens Test: Draw in the Sector View first");
    const list = {
      "Go to the Meeting Place": async () => void (await view.show({ overlay: "places", item: "meet", select: true })),
      "Go to the Bench, by Its NodeRef": async () => {
        if (!(await view.show({ nodeRef: Bench, select: true }))) throw new Error("the sector view did not find the bench");
      },
      "Look Through Shot 1": async () => void (await view.show({ camera: Shot })),
      "Make a Shot from This View": async () => {
        const c = await view.camera();
        shotCount++;
        view.changeOverlay("shots", { unsaved: true, set: [{ kind: "frustum", id: `shot${shotCount}`, label: `Shot ${shotCount}`, position: c.position, yaw: c.yaw, pitch: c.pitch, fov: c.fov, length: 4, handles: ["move", "turn"] }] });
        say(`Shot ${shotCount} stands at ${[c.position.x, c.position.y, c.position.z].map((n) => n.toFixed(2)).join(", ")}, yaw ${c.yaw.toFixed(0)}, pitch ${c.pitch.toFixed(0)}. Move back to see it.`);
      },
      "Move the Meeting Place 2 Metres": async () => view.changeOverlay("places", { set: [{ ...places().items[0], position: at(-1344, 452) }] }),
      "Put Marks by Clicking": async () => {
        for (;;) {
          const place = await view.pickPlace({ hint: `Click where mark ${markCount + 1} goes` });
          heard.push({ place });
          if (!place) return say(`${markCount} mark(s) stand there`);
          markCount++;
          const mark = { kind: "point", id: `mark${markCount}`, label: `Mark ${markCount}`, position: place.position, yaw: 0, shape: "ring", handles: ["move", "turn"] };
          if (markCount === 1) view.setOverlay("marks", { title: "Marks", colour: "#7cfc9a", items: [mark], unsaved: true });
          else view.changeOverlay("marks", { set: [mark], unsaved: true });
          vscode.window.setStatusBarMessage(`Opens Test: mark ${markCount} at ${numbers(place.position)}, on ${place.thing ? `${place.thing.item ?? `entry ${place.thing.entry}`}` : "nothing"}`, 8000);
        }
      },
      "Ask for a Place for 5 Seconds": async () => {
        const end = new vscode.CancellationTokenSource();
        setTimeout(() => end.cancel(), 5000);
        const place = await view.pickPlace({ hint: "Click within 5 seconds" }, end.token);
        heard.push({ place });
        say(place ? `you clicked ${numbers(place.position)}` : "no place");
      },
      "Put the Last One Back": async () => {
        if (!before) throw new Error("drag one of my things first");
        for (const x of before) view.changeOverlay(x.overlay, { set: [x.item] });
      },
      "Save the Shots": async () => view.changeOverlay("shots", { unsaved: false }),
      "Draw 5,000 Boxes": async () => {
        view.setOverlay("many", many());
        await view.show({ overlay: "many" });
      },
      "Draw a Scene of Chairs": async () => {
        view.setOverlay("scene", scene());
        await view.show({ position: at(-1345, 453, Floor + 1), radius: 5 });
      },
      "Move the Orange Chair": async () => view.changeOverlay("scene", { set: [chair("Orange chair", -1347.5, 450.5, { yaw: 0, colour: "#ff8800" })] }),
      "Give the Benches a Look": async () => {
        view.setOverlay("looks", looks());
        await view.show({ position: at(-1349, 454, Floor + 1), radius: 5 });
      },
      "Select the Chairs and a Bench": async () => say(`${await view.select([{ overlay: "scene", item: "Plain chair" }, { overlay: "scene", item: "Orange chair" }, { entry: 67 }])} of the 3 are selected`),
      "Say What Is Selected": async () => {
        const list = await view.selection();
        heard.push({ selection: list });
        say(`selected: ${list.map((t) => (t.kind === "item" ? t.item : `entry ${t.entry}`)).join(", ") || "nothing"}`);
      },
      "Ghost the Other Sectors Round Here": async () => {
        const list = await view.showSectors({ min: at(-1352, 446, 7), max: at(-1340, 460, 13) }, { ghost: true });
        heard.push({ sectors: list });
        say(`${list.length} other sector(s) here${list.length ? `: ${list.slice(0, 3).map((s) => `${s.sector.split("\\").pop().replace(".streamingsector", "")} (${s.things})`).join(", ")}` : ""}`);
      },
      "Draw 5,000 Chairs": async () => {
        view.setOverlay("chairs", chairs());
        await view.show({ overlay: "chairs" });
      },
      "Take the Crate Away": async () => view.changeOverlay("places", { remove: ["crate"] }),
      "Take Everything Away": async () => {
        tool.dispose();
        tool = undefined;
        markCount = 0;
      },
    };
    const picked = await vscode.window.showQuickPick(Object.keys(list), { title: "Opens Test in the Sector View", placeHolder: "What the tool should do in the view" });
    if (picked) await list[picked]();
  });
  const place = guard(async () => {
    const view = await (await register()).open({ position: at(-1346, 452) });
    heard.push({ place: view.sector });
    say(`the place is in ${view.sector.split("\\").pop()}`);
  });
  return [
    vscode.commands.registerCommand("openstest.sectorTool", draw),
    vscode.commands.registerCommand("openstest.sectorPlace", place),
    vscode.commands.registerCommand("openstest.sectorToolActions", actions),
    { dispose: () => tool?.dispose() },
  ];
}

module.exports = { sectorTool, heard };
