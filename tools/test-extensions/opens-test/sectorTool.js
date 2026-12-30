// The sector view's test tool (REDcode issue #35, docs/design/sector-plugins.md, P1): it draws places, an area, a box
// and a camera shot over a rest area of Corpo Plaza, says what the modder picks, and moves and reads the camera.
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
    { kind: "point", id: "meet", label: "Meet the fixer", position: at(-1346, 452), yaw: 90 },
    { kind: "point", id: "wait", label: "V waits here", position: at(-1348, 455), yaw: 180, shape: "ring", colour: "#19f3ff" },
    { kind: "volume", id: "area", label: "Talk area", outline: [at(-1343, 450), at(-1343, 456), at(-1349, 458), at(-1349, 450)], height: 2.5 },
    { kind: "box", id: "crate", label: "Crate", position: at(-1345, 455, Floor + 0.5), size: at(1, 1.6, 1), yaw: 30, colour: "#ff6688" },
  ],
});
const Shot = { position: at(-1340.5, 447.5, Floor + 1.7), yaw: 50, pitch: -6 };
const shots = () => ({ title: "Shots", unsaved: true, items: [{ kind: "frustum", id: "shot1", label: "Shot 1", ...Shot, fov: 40, length: 4 }] });
/** 5,000 small boxes over the street, for how the view holds up. */
const many = () => ({ title: "5,000 Boxes", items: Array.from({ length: 5000 }, (_, i) => ({ kind: "box", id: `b${i}`, position: at(-1380 + (i % 100), 420 + Math.floor(i / 100), 30), size: at(0.5, 0.5, 0.5) })) });

let tool;
let shotCount = 1;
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
        view.changeOverlay("shots", { unsaved: true, set: [{ kind: "frustum", id: `shot${shotCount}`, label: `Shot ${shotCount}`, position: c.position, yaw: c.yaw, pitch: c.pitch, fov: c.fov, length: 4 }] });
        say(`Shot ${shotCount} stands at ${[c.position.x, c.position.y, c.position.z].map((n) => n.toFixed(2)).join(", ")}, yaw ${c.yaw.toFixed(0)}, pitch ${c.pitch.toFixed(0)}. Move back to see it.`);
      },
      "Move the Meeting Place 2 Metres": async () => view.changeOverlay("places", { set: [{ ...places().items[0], position: at(-1344, 452) }] }),
      "Save the Shots": async () => view.changeOverlay("shots", { unsaved: false }),
      "Draw 5,000 Boxes": async () => {
        view.setOverlay("many", many());
        await view.show({ overlay: "many" });
      },
      "Take the Crate Away": async () => view.changeOverlay("places", { remove: ["crate"] }),
      "Take Everything Away": async () => {
        tool.dispose();
        tool = undefined;
      },
    };
    const picked = await vscode.window.showQuickPick(Object.keys(list), { title: "Opens Test in the Sector View", placeHolder: "What the tool should do in the view" });
    if (picked) await list[picked]();
  });
  return [
    vscode.commands.registerCommand("openstest.sectorTool", draw),
    vscode.commands.registerCommand("openstest.sectorToolActions", actions),
    { dispose: () => tool?.dispose() },
  ];
}

module.exports = { sectorTool, heard };
