// A stand-in for another EDGE tool, for REDcode's hand tests. Never published.
// It claims TweakDB records (REDcode issue #22) and says what REDcode passed, and calls
// REDcodeApi.openAnimation as EDGEquest's Preview button will (REDcode issue #21).
const vscode = require("vscode");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { crateGlb, flatPng } = require("./crate");
const { sectorTool, heard } = require("./sectorTool");

const TraumaCrew = "base\\animations\\quest_custom\\q001\\q001_00c_rescuing_girl\\q001_00c_trauma_arrives\\q001_00c_trauma_arrives_male_average.anims";
const TraumaSoldiers = "base\\animations\\quest\\main_quests\\prologue\\q001\\q001_00c_rescuing_girl\\anim\\synced\\synced__q001_00c__male_average.anims";
const TraumaTeam = "ep1\\characters\\entities\\corpo\\corpo__ep1_traumateam_ma.ent";

async function redcode() {
  const ext = vscode.extensions.getExtension("edgemodders.redcode-cyberpunk");
  return ext?.isActive ? ext.exports : await ext?.activate();
}

/** The model the part actions test opened last, for Take the Part Actions Away. */
let partModel;

/** The two actions the part actions test offers (REDcode issue #57). */
const TestPartActions = [
  { id: "openstest.paint", label: "Paint This Part" },
  { id: "openstest.where", label: "Show Position" },
];

/** What Move the Crate offers (REDcode issue #68), as EDGEfab's Add Motion would: the lid's hinge is its back edge. */
const LidHinge = [0, 0.8, -0.32];
const bobAndSpin = (times) => ({ parts: { crate_lid: [{ kind: "bob", axis: [0, 1, 0], speed: 0.4 * times, amount: 0.15 }, { kind: "spin", axis: [0, 1, 0], speed: 60 * times }] } });
const TestMotions = [
  { label: "Lid: bob and spin", motions: bobAndSpin(1) },
  { label: "Lid: bob and spin, three times faster", motions: bobAndSpin(3) },
  { label: "Lid: swing on its back edge", motions: { parts: { crate_lid: [{ kind: "swing", axis: [1, 0, 0], speed: 0.3, amount: 25, pivot: LidHinge }] } } },
  { label: "Whole crate: spin, the lid slides", motions: { whole: [{ kind: "spin", axis: [0, 1, 0], speed: 45, reverse: true }], parts: { crate_lid: [{ kind: "slide", axis: [1, 0, 0], speed: 0.4, amount: 0.3 }] } } },
  { label: "Stop", motions: null },
];

/** The section test's crate (REDcode issue #62), and the run stepping through its parts. */
let sectionModel;
let sectionRun;

/** Three tiny projects in a folder made here and cleared here, packed into one mod twice at once; what came out, in lines. */
async function packTogether(api) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "openstest-pack-"));
  try {
    const write = (file, text) => {
      fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
      fs.writeFileSync(path.join(root, file), text);
    };
    const state = () => ["one", "two", "master"].flatMap((n) => fs.readdirSync(path.join(root, n), { recursive: true }).map((f) => `${n}/${f}`)).sort().join("|");
    for (const n of ["one", "two", "master"]) {
      write(`${n}/${n}.cpmodproj`, `<CP77Mod><Name>${n}</Name><ModName>${n}</ModName></CP77Mod>`);
      write(`${n}/source/resources/${n}.xl`, `# ${n}\n`);
    }
    write("one/source/archive/base/test/one.txt", "one");
    write("two/source/archive/base/test/two.txt", "two");
    write("two/source/archive/base/test/shared.txt", "two");
    write("master/source/archive/base/test/shared.txt", "master");
    const before = state();
    const ask = (into) => api.pack({ project: path.join(root, "master"), add: [path.join(root, "one"), path.join(root, "two", "two.cpmodproj")], into: path.join(root, into), redmod: false });
    const results = await Promise.all([ask("first"), ask("second")]);
    const lines = ["Two packs asked for at once:"];
    for (const r of results) lines.push(`  ${path.relative(root, r.archive)}: ${r.archiveFiles} files; in more than one project: ${r.shared.map((s) => `${s.path} (${s.projects.join(", then ")})`).join("; ")}; warnings: ${r.warnings.length}`);
    const unchanged = state() === before;
    lines.push(`The projects' folders: ${unchanged ? "unchanged" : "CHANGED"}`);
    const refused = await api.pack({ project: path.join(root, "master"), into: path.join(root, "first") }).then(() => "NOT REFUSED", (e) => e.message);
    lines.push(`A second pack into the first folder: ${refused}`);
    const good = results.every((r, i) => {
      const dir = path.join(root, ["first", "second"][i], "archive", "pc", "mod");
      return r.archiveFiles === 3 && r.shared.length === 1 && r.shared[0].projects.join() === "two,master" && ["master.archive", "one.xl", "two.xl", "master.xl"].every((f) => fs.existsSync(path.join(dir, f)));
    });
    lines.push(good && unchanged && /not empty/.test(refused) ? "All as expected." : "NOT as expected.");
    return lines;
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

/** The colours the section test "matches" each part to, first try and Again. */
const MatchColours = { crate_body: ["#b5651d", "#6b8e23"], crate_lid: ["#2f4f8f", "#c0392b"] };

/**
 * Steps through the crate's two parts as EDGEfab's Match Materials would: each waiting, then working with its bar
 * filling, then done with a swatch, a picture and Again, its material set in place. Stop keeps what is not done.
 */
/**
 * How fast the section test goes: a wait before the first part, so the tab has loaded and the steps can be read, then
 * each part works for about ten seconds in steps. A script that checks this file may set it faster.
 */
exports.pace = { start: 3000, step: 1000, steps: 10 };

function runMatch(api, file, dir, only) {
  // Stop wakes the wait it is in, so the run ends at once and the rows not done turn to kept.
  const run = {
    stopped: false,
    wake: undefined,
    stop() {
      this.stopped = true;
      this.wake?.();
    },
  };
  sectionRun = run;
  const parts = only ? [only] : ["crate_body", "crate_lid"];
  const tries = new Map();
  const rowOf = (material, state, extra = {}) => ({ id: material, material, label: material, state, ...extra });
  const section = (progress, text) => ({
    title: "Match Materials",
    text,
    progress,
    buttons: [{ id: "openstest.stop", label: "Stop" }],
    rows: ["crate_body", "crate_lid"].map((m) => rowOf(m, "waiting")),
  });
  const wait = (ms) =>
    new Promise((resolve) => {
      const done = () => {
        clearTimeout(timer);
        run.wake = undefined;
        resolve();
      };
      const timer = setTimeout(done, ms);
      run.wake = done;
    });
  const pace = exports.pace;
  const step = async () => {
    try {
      if (!only) {
        await api.setModelSection(file, section(0, "Matching 2 parts to game materials"));
        await wait(pace.start);
      }
      for (const [i, material] of parts.entries()) {
        for (let s = 0; s <= pace.steps; s++) {
          if (run.stopped) throw new Error("stopped");
          await api.updateModelRow(file, rowOf(material, "working", { progress: s / pace.steps, detail: "Looking at the picture" }));
          await wait(pace.step);
        }
        if (run.stopped) throw new Error("stopped");
        const n = tries.get(material) ?? 0;
        tries.set(material, n + 1);
        const hex = MatchColours[material][(n + (only ? 1 : 0)) % 2];
        const png = flatPng(hex);
        const picture = path.join(dir, `${material}-${hex.slice(1)}.png`);
        fs.writeFileSync(picture, png);
        // The body's map as PNG bytes, the lid's as a base64 string: setModelMaterials takes both.
        await api.setModelMaterials(file, { [material]: { baseColor: material === "crate_body" ? png : png.toString("base64"), fidelity: "approximate" } });
        await api.updateModelRow(file, rowOf(material, "done", { detail: `Picked ${hex}`, swatches: [hex], pictures: [{ file: picture, label: "the pick" }], buttons: [{ id: "openstest.again", label: "Again" }] }));
        // A section without rows moves the bar and the line and keeps the rows (REDcode after 0.10.20).
        if (!only) await api.setModelSection(file, { ...section((i + 1) / parts.length, i + 1 === parts.length ? "Both parts matched" : `Matched ${i + 1} of 2`), rows: undefined });
      }
    } catch (e) {
      if (run.stopped) {
        for (const material of parts) if (!tries.has(material)) await api.updateModelRow(file, rowOf(material, "kept", { detail: "Stopped before it was matched" })).catch(() => undefined);
      } else void vscode.window.showErrorMessage(`Opens Test: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      if (sectionRun === run) sectionRun = undefined;
    }
  };
  void step();
}

/**
 * REDcode issue #66: what this stand-in gives a crate's tab again after a window reload, without bringing it forward, as
 * EDGEfab would: the part actions test's crate its actions, the section test's its finished section and materials.
 */
async function restored(api, file) {
  if (path.basename(path.dirname(file)) === "motion") {
    // The crate that moves (REDcode issue #68): its motion is given again, and a pause the modder left stays.
    await api.openModel(file, { reveal: false, partActions: TestPartActions });
    await api.setModelMotions(file, TestMotions[0].motions);
    return;
  }
  const matched = path.basename(path.dirname(file)) === "section";
  if (!matched) {
    await api.openModel(file, { reveal: false, partActions: TestPartActions });
    partModel = file;
    return;
  }
  await api.openModel(file, { reveal: false });
  sectionModel = file;
  const names = ["crate_body", "crate_lid"];
  const materials = Object.fromEntries(names.map((n) => [n, { baseColor: flatPng(MatchColours[n][0]), fidelity: "approximate" }]));
  await api.setModelMaterials(file, materials);
  await api.setModelSection(file, {
    title: "Match Materials",
    text: "Both parts matched, given again after the reload",
    rows: names.map((n) => ({ id: n, material: n, label: n, state: "done", detail: `Picked ${MatchColours[n][0]}`, swatches: [MatchColours[n][0]] })),
  });
}

exports.activate = (context) => {
  // REDcodeApi.onModelRestored and openModels (REDcode issue #66): the tabs a window reload brings back.
  void redcode().then((api) => {
    if (typeof api?.onModelRestored !== "function") return;
    const back = new Set();
    const again = (file) => {
      if (back.has(file)) return;
      back.add(file);
      restored(api, file).then(
        () => void vscode.window.showInformationMessage(`Opens Test got ${path.basename(path.dirname(file))}/${path.basename(file)} back after the reload`),
        (e) => void vscode.window.showErrorMessage(`Opens Test: ${e instanceof Error ? e.message : String(e)}`),
      );
    };
    context.subscriptions.push(api.onModelRestored((e) => again(e.file)));
    // One that came back before this extension listened.
    for (const file of api.openModels()) again(file);
  });
  // REDcodeApi.onModelEvent (REDcode issue #62): each button in the section of a model this extension opened, in a message.
  void redcode().then((api) => {
    if (typeof api?.onModelEvent !== "function") return;
    context.subscriptions.push(
      api.onModelEvent((e) => {
        void vscode.window.showInformationMessage(`Opens Test got the button ${e.button}${e.row ? ` on the row ${e.row}` : " in the section"}, in ${path.basename(e.file)}`);
        if (e.button === "openstest.stop" && sectionRun) {
          sectionRun.stop();
        } else if (e.button === "openstest.again" && e.row && !sectionRun) {
          runMatch(api, e.file, path.dirname(e.file), e.row);
        }
      }),
    );
  });
  // REDcodeApi.onPartAction (REDcode issue #57): each pick on a part of a model this extension opened, in a message.
  void redcode().then((api) => {
    if (typeof api?.onPartAction !== "function") return;
    context.subscriptions.push(
      api.onPartAction((e) => {
        const p = e.point;
        const where = `(${p.x.toFixed(3)}, ${p.y.toFixed(3)}, ${p.z.toFixed(3)}) in ${e.space === "game" ? "the game's axes, Z up" : "the GLB's axes, Y up"}`;
        void vscode.window.showInformationMessage(`Opens Test got ${e.action} on ${e.material || "a part with no material name"} (submesh ${e.submesh}, LOD ${e.lod}${e.appearance ? `, appearance ${e.appearance}` : ""}) at ${where}, in ${path.basename(e.file)}`);
      }),
    );
  });
  context.subscriptions.push(
    vscode.commands.registerCommand("openstest.open", (record) => {
      void vscode.window.showInformationMessage(`Opens Test got ${JSON.stringify(record)}`);
    }),
    vscode.commands.registerCommand("openstest.openAnimation", async () => {
      const api = await redcode();
      if (typeof api?.openAnimation !== "function") {
        void vscode.window.showWarningMessage("This REDcode has no openAnimation.");
        return;
      }
      await api.openAnimation(TraumaCrew, "q001_00c_trauma_arrives___med_2_idle__01");
    }),
    vscode.commands.registerCommand("openstest.openAnimationOnEntity", async () => {
      // A2 (REDcode 0.10.12): the soldiers' landing from the AV, on the Trauma Team paramedic's own meshes.
      const api = await redcode();
      if (typeof api?.openAnimation !== "function") {
        void vscode.window.showWarningMessage("This REDcode has no openAnimation.");
        return;
      }
      await api.openAnimation(TraumaSoldiers, "synced__q001_00c_trauma_arrives_soldiers__land_v1__soldier_01", { entity: TraumaTeam, appearance: "corpo__traumateam_ma_paramedic__lvl1_01" });
    }),
    vscode.commands.registerCommand("openstest.packProjects", async () => {
      // REDcode issue #67: any project packed with others added, into a folder of the caller's, two at the same time.
      const api = await redcode();
      if (api?.packsAnyProject !== true) {
        void vscode.window.showWarningMessage("This REDcode's pack takes no options.");
        return;
      }
      const lines = await packTogether(api).catch((e) => [`Failed: ${e instanceof Error ? e.message : String(e)}`]);
      await vscode.window.showTextDocument(await vscode.workspace.openTextDocument({ content: lines.join("\n"), language: "plaintext" }));
    }),
    vscode.commands.registerCommand("openstest.readKey", async () => {
      // Keys (REDcode issue #33, K4b): another extension asking REDcode for a key, as EDGEhack or EDGEwave will.
      const api = await redcode();
      if (!api?.keys) {
        void vscode.window.showWarningMessage("This REDcode has no keys API.");
        return;
      }
      try {
        const key = await api.keys.get("tripo", "Opens Test");
        if (key) {
          void vscode.window.showInformationMessage(`Opens Test read the Tripo key: ...${key.slice(-4)}`);
          return;
        }
        // keys.status (unreleased): why there is none, asking nothing.
        const s = typeof api.keys.status === "function" ? await api.keys.status("tripo", "Opens Test") : undefined;
        const why = !s ? "none set, or not allowed" : s.access === "denied" ? "you said Don't Allow" : !s.set ? "none set" : s.unreadable ? "the store's file can't be read here" : s.access === "unasked" ? "the question was dismissed" : "none";
        void vscode.window.showInformationMessage(`Opens Test: no key (${why}). Status: ${s ? JSON.stringify(s) : "no status call"}`);
      } catch (e) {
        void vscode.window.showErrorMessage(`Opens Test: ${e instanceof Error ? e.message : String(e)}`);
      }
    }),
    vscode.commands.registerCommand("openstest.openSector", async () => {
      // The sector view (REDcode 0.10.15, agreed with EDGEbuilder in its #8): a sector at one node data entry, picked and framed.
      const api = await redcode();
      if (typeof api?.openSector !== "function") {
        void vscode.window.showWarningMessage("This REDcode has no openSector.");
        return;
      }
      await api.openSector("base\\worlds\\03_night_city\\_compiled\\default\\exterior_-22_7_0_0.streamingsector", { select: 780 });
    }),
    // Overlays, picks and the camera in the sector view (REDcode issue #35).
    ...sectorTool(redcode),
    vscode.commands.registerCommand("openstest.openSectorMany", async () => {
      // Sector selection (docs/design/sector-selection.md): several entries selected at once, the first current.
      const api = await redcode();
      if (typeof api?.openSector !== "function") {
        void vscode.window.showWarningMessage("This REDcode has no openSector.");
        return;
      }
      try {
        await api.openSector("base\\worlds\\03_night_city\\_compiled\\default\\exterior_-22_7_0_0.streamingsector", { select: [780, 692, 443] });
      } catch (e) {
        void vscode.window.showErrorMessage(`Opens Test: ${e instanceof Error ? e.message : String(e)}`);
      }
    }),
    vscode.commands.registerCommand("openstest.openFileAtNode", async () => {
      // REDcode issue #12, step 3: openFile on a mesh at a node opens its tree there, not its 3D view.
      const api = await redcode();
      try {
        await api.openFile("base\\characters\\garment\\player_equipment\\feet\\s1_055_shoe__converse\\s1_055_pwa_shoe__converse.mesh", "appearances.0");
      } catch (e) {
        void vscode.window.showErrorMessage(`Opens Test: ${e instanceof Error ? e.message : String(e)}`);
      }
    }),
    vscode.commands.registerCommand("openstest.openMesh", async () => {
      // REDcode issue #38 (EDGEmat's View in 3D): a mesh's 3D view on a given look; a second pick switches the open tab.
      const api = await redcode();
      if (typeof api?.openMesh !== "function") {
        void vscode.window.showWarningMessage("This REDcode has no openMesh.");
        return;
      }
      const appearance = await vscode.window.showQuickPick(["red", "default", "white", "RED", "not_a_look"], { placeHolder: "The look to open the sneakers on" });
      if (!appearance) return;
      try {
        await api.openMesh("base\\characters\\garment\\player_equipment\\feet\\s1_055_shoe__converse\\s1_055_pwa_shoe__converse.mesh", { appearance });
      } catch (e) {
        void vscode.window.showErrorMessage(`Opens Test: ${e instanceof Error ? e.message : String(e)}`);
      }
    }),
    vscode.commands.registerCommand("openstest.materials", async () => {
      // RC20, the owner's looks at EDGEmat's materials (#42, #43, #46, #48): each test's file by a plain name.
      const api = await redcode();
      if (typeof api?.openMesh !== "function" || typeof api?.openSector !== "function") {
        void vscode.window.showWarningMessage("This REDcode has no openMesh or openSector.");
        return;
      }
      const jacket = "base\\characters\\garment\\corp_arasaka\\torso\\t2_078_jacket__samurai\\";
      const signs = "base\\environment\\decoration\\advertising\\signage\\neon_japanese_text\\";
      const sector = "base\\worlds\\03_night_city\\_compiled\\default\\exterior_-6_4_0_2.streamingsector";
      // By its mesh, not by a number: a game update moves a sector's entries (the sign was 3589 until 2.51, then 3600).
      const inSector = (mesh) => async () => {
        if (!api.bridge()) await api.openSector(sector);
        const { items } = await api.bridge().request("sector.nodes", { path: sector });
        const found = items.find((i) => i.kind !== "worldInstancedMeshNode" && i.resource?.toLowerCase().endsWith(`\\${mesh}`));
        if (!found) throw new Error(`${mesh} is not in ${sector} any more`);
        await api.openSector(sector, { select: found.index });
      };
      // DC4: a dumpster with graffiti on a Watson street, the one nearest its place (a game update moves entry numbers).
      const dumpster = async () => {
        const watson = "base\\worlds\\03_night_city\\_compiled\\default\\exterior_-22_25_0_0.streamingsector";
        if (!api.bridge()) await api.openSector(watson);
        const { items } = await api.bridge().request("sector.nodes", { path: watson });
        const far = (i) => Math.hypot(i.transform.position[0] + 1372.2, i.transform.position[1] - 1658.2);
        const [found] = items.filter((i) => i.resource?.toLowerCase().endsWith("\\medium_dumpster_a.mesh") && i.appearance === "appearance_4" && i.transform).sort((a, b) => far(a) - far(b));
        if (!found) throw new Error("the dumpster is not in its sector any more");
        await api.openSector(watson, { select: found.index });
      };
      // Without EDGEmat in the window this fails with VS Code's "command not found", shown below.
      const setup = (mesh) => () => vscode.commands.executeCommand("edgemat.openMesh", { mesh });
      const items = [
        { label: "Arasaka jacket", run: () => api.openMesh(`${jacket}t2_078_ma_jacket__samurai.mesh`, { appearance: "default" }) },
        { label: "Arasaka jacket's setup, in EDGEmat", run: setup(`${jacket}textures\\ml_t2_078_ma_jacket__samurai.mlsetup`) },
        { label: "Neon sign", run: () => api.openMesh(`${signs}neon_24_open_arrow_a.mesh`, { appearance: "default" }) },
        { label: "Neon sign in its sector", run: inSector("neon_24_open_arrow_a.mesh") },
        { label: "Neon sign's setup, in EDGEmat", run: setup(`${signs}textures\\neon_24_open_arrow.mlsetup`) },
        { label: "Glass floor in its sector", run: inSector("int_common_a_floor_glass_l600_w600_c.mesh") },
        { label: "Quadra Type-66 Avenger body", run: () => api.openMesh("base\\vehicles\\sport\\v_sport2_quadra_type66\\entities\\meshes\\v_sport2_quadra_type66_vtech__ext01_body_01.mesh", { appearance: "avenger_03" }) },
        { label: "Quadra Turbo-R body", run: () => api.openMesh("base\\vehicles\\sport\\v_sport1_quadra_turbo\\entities\\meshes\\v_sport1_quadra_turbo__ext01_body_01.mesh", { appearance: "player" }) },
        { label: "Dumpster with graffiti in its sector", run: dumpster },
        { label: "Dumpster with graffiti", run: () => api.openMesh("base\\environment\\decoration\\garbage\\bins\\medium_dumpster\\medium_dumpster_a.mesh", { appearance: "appearance_4" }) },
      ];
      const picked = await vscode.window.showQuickPick(items, { placeHolder: "The thing to open" });
      if (!picked) return;
      try {
        await picked.run();
      } catch (e) {
        void vscode.window.showErrorMessage(`Opens Test: ${e instanceof Error ? e.message : String(e)}`);
      }
    }),
    vscode.commands.registerCommand("openstest.openAnimationSet", async () => {
      // A3 (REDcode 0.10.15): the soldiers' landing as a synced set, the AV and soldier_02 with it, soldier_02 on the paramedic.
      const api = await redcode();
      if (typeof api?.openAnimation !== "function") {
        void vscode.window.showWarningMessage("This REDcode has no openAnimation.");
        return;
      }
      await api.openAnimation(TraumaSoldiers, "synced__q001_00c_trauma_arrives_soldiers__land_v1__soldier_01", {
        set: true,
        entities: { soldier_02: { entity: TraumaTeam, appearance: "corpo__traumateam_ma_paramedic__lvl1_01" } },
      });
    }),
    vscode.commands.registerCommand("openstest.openModel", async () => {
      // REDcode issue #29 (0.10.15): a .glb in a titled 3D tab, as EDGEfab opens each prop's view.glb.
      const api = await redcode();
      if (typeof api?.openModel !== "function") {
        void vscode.window.showWarningMessage("This REDcode has no openModel.");
        return;
      }
      const picked = await vscode.window.showOpenDialog({ canSelectMany: false, filters: { Models: ["glb", "gltf", "mesh"] }, title: "A model to open with a title" });
      if (!picked?.[0]) return;
      const title = await vscode.window.showInputBox({ prompt: "The tab's title", value: "a battered vending machine" });
      if (title === undefined) return;
      await api.openModel(picked[0].fsPath, { title });
    }),
    vscode.commands.registerCommand("openstest.openModelParts", async () => {
      // REDcode issue #57 (EDGEfab's GM3): a model opened with actions on its parts, as EDGEfab offers Use a Game Material.
      const api = await redcode();
      if (typeof api?.onPartAction !== "function") {
        void vscode.window.showWarningMessage("This REDcode has no onPartAction (it is newer than 0.10.20).");
        return;
      }
      const crate = { label: "The test crate", description: "two parts: crate_body and crate_lid, made here" };
      const pickFile = { label: "A model I pick...", description: ".glb, .gltf, or a .mesh on disk" };
      const which = await vscode.window.showQuickPick([crate, pickFile], { placeHolder: "The model to open with part actions" });
      if (!which) return;
      let file;
      if (which === crate) {
        const dir = context.globalStorageUri.fsPath;
        fs.mkdirSync(dir, { recursive: true });
        file = path.join(dir, "crate.glb");
        fs.writeFileSync(file, crateGlb());
      } else {
        const picked = await vscode.window.showOpenDialog({ canSelectMany: false, filters: { Models: ["glb", "gltf", "mesh"] }, title: "A model to open with part actions" });
        if (!picked?.[0]) return;
        file = picked[0].fsPath;
      }
      try {
        await api.openModel(file, { title: which === crate ? "Test crate" : undefined, partActions: TestPartActions });
        partModel = file;
      } catch (e) {
        void vscode.window.showErrorMessage(`Opens Test: ${e instanceof Error ? e.message : String(e)}`);
      }
    }),
    vscode.commands.registerCommand("openstest.matchModel", async () => {
      // REDcode issue #62 (EDGEfab's Match Materials): a section of two rows on the crate, stepped through, each part's
      // material set in place as it is done.
      const api = await redcode();
      if (typeof api?.setModelSection !== "function") {
        void vscode.window.showWarningMessage("This REDcode has no setModelSection (it is newer than 0.10.20).");
        return;
      }
      if (sectionRun) {
        void vscode.window.showWarningMessage("Opens Test is matching already: press Stop in the section first.");
        return;
      }
      const dir = path.join(context.globalStorageUri.fsPath, "section");
      fs.mkdirSync(dir, { recursive: true });
      const file = path.join(dir, "crate.glb");
      // Written only when it differs: writing it again would make the open view read it again and move the camera.
      const glb = crateGlb();
      if (!fs.existsSync(file) || !fs.readFileSync(file).equals(glb)) fs.writeFileSync(file, glb);
      try {
        await api.openModel(file, { title: "Test crate: Match Materials" });
        sectionModel = file;
        runMatch(api, file, dir);
      } catch (e) {
        void vscode.window.showErrorMessage(`Opens Test: ${e instanceof Error ? e.message : String(e)}`);
      }
    }),
    vscode.commands.registerCommand("openstest.moveModel", async () => {
      // REDcode issue #68 (EDGEfab's Add Motion): simple motions on the crate, each pick replacing the one before in place.
      const api = await redcode();
      if (typeof api?.setModelMotions !== "function") {
        void vscode.window.showWarningMessage("This REDcode has no setModelMotions (it is newer than 0.10.20).");
        return;
      }
      const picked = await vscode.window.showQuickPick(TestMotions, { placeHolder: "How the test crate moves" });
      if (!picked) return;
      const dir = path.join(context.globalStorageUri.fsPath, "motion");
      fs.mkdirSync(dir, { recursive: true });
      const file = path.join(dir, "crate.glb");
      // Written only when it differs: writing it again would make the open view read it again and move the camera.
      const glb = crateGlb();
      if (!fs.existsSync(file) || !fs.readFileSync(file).equals(glb)) fs.writeFileSync(file, glb);
      try {
        await api.openModel(file, { title: "Test crate: Motion", partActions: TestPartActions });
        await api.setModelMotions(file, picked.motions);
      } catch (e) {
        void vscode.window.showErrorMessage(`Opens Test: ${e instanceof Error ? e.message : String(e)}`);
      }
    }),
    vscode.commands.registerCommand("openstest.clearMatch", async () => {
      // The section and the set materials taken away: the crate shows its own colours again, the side list only its submeshes.
      const api = await redcode();
      if (!sectionModel || typeof api?.setModelSection !== "function") {
        void vscode.window.showWarningMessage("Run Opens Test: Match the Crate's Materials first.");
        return;
      }
      sectionRun?.stop();
      try {
        await api.setModelSection(sectionModel, null);
        await api.setModelMaterials(sectionModel, { crate_body: null, crate_lid: null });
        void vscode.window.showInformationMessage("Opens Test took its section and materials off the crate.");
      } catch (e) {
        void vscode.window.showErrorMessage(`Opens Test: ${e instanceof Error ? e.message : String(e)}`);
      }
    }),
    vscode.commands.registerCommand("openstest.clearModelParts", async () => {
      // openModel again on the same file with an empty list: the menu goes, and a right-click pans as before.
      const api = await redcode();
      if (!partModel) {
        void vscode.window.showWarningMessage("Run Opens Test: Open a Model with Part Actions first.");
        return;
      }
      await api.openModel(partModel, { partActions: [] });
      void vscode.window.showInformationMessage(`Opens Test took the part actions off ${path.basename(partModel)}.`);
    }),
    vscode.commands.registerCommand("openstest.closeModel", async () => {
      const api = await redcode();
      if (typeof api?.closeModel !== "function") {
        void vscode.window.showWarningMessage("This REDcode has no closeModel.");
        return;
      }
      const picked = await vscode.window.showOpenDialog({ canSelectFiles: false, canSelectFolders: true, title: "Close the titled 3D tabs of files under this folder" });
      if (!picked?.[0]) return;
      void vscode.window.showInformationMessage(`closeModel closed ${api.closeModel(picked[0].fsPath)} tab(s).`);
    }),
    vscode.commands.registerCommand("openstest.openAnimationNotAnims", async () => {
      const api = await redcode();
      try {
        await api.openAnimation("base\\journal\\cooked_journal.journal");
      } catch (e) {
        void vscode.window.showInformationMessage(`Opens Test: REDcode refused it: ${e.message}`);
      }
    }),
    // REDcodeApi.revealInProject, as EDGEmat calls it after adding a mesh to a project (REDcode issue #27).
    vscode.commands.registerCommand("openstest.revealInProject", async () => {
      const api = await redcode();
      if (typeof api?.revealInProject !== "function") {
        void vscode.window.showWarningMessage("This REDcode has no revealInProject.");
        return;
      }
      const active = vscode.window.activeTextEditor?.document.uri;
      const file = await vscode.window.showInputBox({ prompt: "A path on disk to reveal in REDcode's Project view", value: active?.scheme === "file" ? active.fsPath : "" });
      if (file === undefined) return;
      const shown = await api.revealInProject(file);
      void vscode.window.showInformationMessage(`Opens Test: revealInProject answered ${shown}`);
    }),
  );
  // What the sector view's test tool heard, for a script that runs the hand test.
  return { heard };
};
