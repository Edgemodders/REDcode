// The CR2W editor page. Talks only to the extension (see cr2wEditor.ts), which forwards to the bridge.
// State: nodes fetched so far, the selected path, the types described so far, and the view mode:
// "tree" (tree and property grid) or "table" (localization rows).
"use strict";
(() => {
  const vscode = acquireVsCodeApi();
  const $ = (id) => document.getElementById(id);
  // What the footer showed as the selected path, before the search box took its place (the Properties heading says it).
  let shownPath = "";
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

  // ---- extension messaging ------------------------------------------------------------------
  let nextId = 1;
  const pending = new Map();
  const inflight = new Set();
  /** A call to the host; long ones (the clip index's build) pass held = false, so a save does not wait for them. */
  function request(type, params = {}, held = true) {
    const p = new Promise((resolve, reject) => {
      const id = nextId++;
      pending.set(id, { resolve, reject });
      vscode.postMessage({ type, id, ...params });
    });
    if (!held) return p;
    inflight.add(p);
    p.finally(() => inflight.delete(p)).catch(() => undefined);
    return p;
  }

  /** Before a save: commit the input being edited (blur fires its change) and let in-flight patches land. */
  async function flush(id) {
    const active = document.activeElement;
    if (active && active !== document.body && (active.tagName === "INPUT" || active.tagName === "SELECT") && active.id !== "search" && active.id !== "filter" && active.id !== "partsFilter") {
      active.blur();
    }
    await Promise.allSettled([...inflight]);
    vscode.postMessage({ type: "flushed", id });
  }

  // The Properties view runs this same page with everything but the grid hidden. It follows the
  // editor's selection and edits through the same document; the editor hears about its edits as "changed".
  const sidebar = document.body.dataset.mode === "sidebar";
  // The tree on its own (To Tab, and the Tree view in the panel): the tree and grid only, never the file's own view.
  // It edits and selects like the editor; the editor's 3D view follows what it selects.
  const treeOnly = document.body.dataset.mode === "tree";
  /** The node data entries the sector view last selected for the tree, so moving inside one entry does not frame it again. */
  let followedEntries = "";

  window.addEventListener("message", (e) => {
    const m = e.data;
    if (m.type === "reply") {
      const p = pending.get(m.id);
      pending.delete(m.id);
      if (!p) return;
      m.ok ? p.resolve(m.value) : p.reject(new Error(m.error));
    } else if (m.type === "document") {
      onDocument(m);
    } else if (m.type === "reload") {
      if (info && typeof m.bytes === "number") {
        info.bytes = m.bytes;
        showSize();
      }
      reloadAll(m.reason);
      // The sector view's Properties tab shows values: after undo and redo it reads them again, and a script's
      // line about what it applied no longer holds.
      if (mode === "sector") {
        meshView?.refreshProps?.();
        if (m.reason === "undo" || m.reason === "redo") meshView?.undone?.();
      }
    } else if (m.type === "materialsChanged") {
      meshView?.refreshMaterials?.(m);
    } else if (m.type === "partActions") {
      // The tool that opened this mesh with openModel changed its actions on a part (REDcode issue #57).
      // Only the mesh view has the call; one kept while the tree shows takes it too.
      meshView?.setPartActions?.(m.actions ?? []);
    } else if (m.type === "animsMakeStage") {
      meshView?.makeStage?.(m.stage, m.detail);
    } else if (m.type === "changed") {
      // Another page edited the document: refetch and redraw, keeping the selection and expansion.
      reloadAll("an edit elsewhere");
      if (mode === "sector") meshView?.refreshProps?.();
    } else if (m.type === "select") {
      if (sidebar) { selected = m.path ?? ""; shownPath = selected || "(root)"; void renderGrid(); }
      // The table, atlas and 3D views fill the grid themselves: keep the selection for the tree, do not draw over them.
      // So do the first moments of opening, while the editor still works out which view the file gets.
      else if (opening || isSpecial()) {
        selected = m.path ?? "";
        shownPath = selected || "(root)";
        if (mode === "sector") void followInSector(selected);
      }
      else { expandTo(m.path ?? ""); void select(m.path ?? "", true, true); }
    } else if (m.type === "attach") {
      nodes.clear();
      if (treeOnly) { expanded.clear(); expanded.add(""); }
      vscode.postMessage({ type: "ready", sidebar: sidebar || treeOnly });
    } else if (m.type === "none") {
      info = null;
      $("propsLabel").textContent = "Properties";
      $("grid").replaceChildren(el("div", "dim", `Open a game file in the CR2W editor to see its ${treeOnly ? "tree" : "properties"} here.`));
      if (treeOnly) {
        $("treeRoot").replaceChildren();
        $("file").textContent = "No file";
        $("type").textContent = "";
        $("size").textContent = "";
      }
    } else if (m.type === "reveal") {
      // The host opens the file at a node (REDcodeApi.openFile): the tree, expanded to it and selected.
      if (sidebar) return;
      selected = m.path ?? "";
      expandTo(selected);
      if (opening) { revealing = true; shownPath = selected || "(root)"; }
      else { mode = "tree"; void render(true).then(() => revealInTree(selected)); }
    } else if (m.type === "waitStep") {
      // What the host is doing for a view not up yet, such as "Finding the workspot's clips: 8 of 23 sets".
      if (waitStep?.isConnected) waitStep.textContent = m.text;
    } else if (m.type === "showRow") {
      // The host asks for a table row (LocKeys: Add to Project Onscreens); before the table is up, it waits for it.
      if (sidebar) return;
      pendingRow = m.index;
      if (table && mode === "table") void showPendingRow();
    } else if (m.type && m.type.startsWith("sector") && m.type !== "sectorPayload") {
      // Other tools' things and their questions (REDcode issue #35), whatever the tab shows now: the 3D view is kept
      // behind the tree. A tool that moves the camera brings the 3D view back.
      if (/^sector(Overlay|OverlayChange|OverlayGone|ToolActions|ToolSection|Ask|AskEnd)$/.test(m.type)) {
        if (home !== "sector" || sidebar || treeOnly) return;
        if (!meshView?.receive) {
          if (m.type === "sectorAsk") pendingAsks.push(m);
          else if (m.type === "sectorAskEnd") pendingAsks = pendingAsks.filter((a) => a.ask !== m.ask);
          else missedThings.push(m);
          return;
        }
        if ((m.show || m.place) && mode !== "sector") { mode = "sector"; void render(true).then(() => meshView?.receive?.(m)); }
        else meshView.receive(m);
        return;
      }
      // The sector view's meshes, markers and progress, streamed by the host while it loads.
      if (mode === "sector" && meshView?.receive) meshView.receive(m);
      // A script's line for a view not up yet (a run applied to a project's copy, which opens with it): kept for it.
      else if (m.type === "sectorScript") pendingScriptLine = m;
    } else if (m.type === "showSectorEntry") {
      // REDcodeApi.openSector's select: the node data entry, picked and framed; before the view is up, it waits.
      // show: the tree in its own tab asked for its 3D link, so the editor goes to its 3D view if it shows the tree.
      if (sidebar || treeOnly) return;
      if (mode === "sector" && meshView?.selectEntry) meshView.selectEntry(m.entry);
      else if (m.show && home === "sector") void showIn3d(m.entry);
      else pendingSectorEntry = m.entry;
    } else if (m.type === "showAppearance") {
      // REDcodeApi.openMesh's appearance (REDcode issue #38): the open 3D view switches; before it is up, it waits.
      if (sidebar) return;
      if (mode === "mesh" && meshShown && meshView?.showAppearance) {
        // A look the view does not know yet: a tool that just wrote it asks before the file is read again (#59).
        newLook = meshView.showAppearance(m.name) ? null : { name: m.name, until: Date.now() + 10000 };
      } else pendingAppearance = m.name;
    } else if (m.type === "timelineAddGameClip") {
      // Use in Timeline from another tab: the clip goes on this page's timeline at its time marker.
      meshView?.addGameClip?.(m.set, m.clip);
    } else if (m.type === "animsPairChanged") {
      // The pair mode: the other person's clip or place changed in another tab.
      meshView?.pairChanged?.();
    } else if (m.type === "showAnimation") {
      // The host asks for an animation (REDcodeApi.openAnimation); before the view is up, it waits for it.
      if (sidebar) return;
      if (m.rebody && mode === "anims") {
        // Another entity to play on: the view is built again on it, at the animation asked for.
        pendingAnimation = m.name ?? null;
        pendingPlaySet = !!m.playSet;
        disposeMesh();
        void render(true);
      } else if (meshView?.showAnimation && mode === "anims") {
        // From a pair's other person: the same place and moment, not the clip from its start.
        if (m.state && meshView.goTo) meshView.goTo(m.state);
        else if (m.name) meshView.showAnimation(m.name, { playSet: !!m.playSet });
      } else {
        pendingAnimation = m.name ?? null;
        pendingPlaySet = !!m.playSet;
        if (m.state) keptAnimState = m.state;
        // Another entity while the tree shows: the kept view is on the old body, so it is built again.
        if (m.rebody) disposeMesh();
        if (!opening && home === "anims" && mode !== "anims") { mode = "anims"; void render(true); }
      }
    } else if (m.type === "flush") {
      void flush(m.id);
    } else if (m.type === "error") {
      $("file").textContent = "Could not open the file";
      openDone();
      status(m.error, "error");
      $("grid").replaceChildren(el("div", "error", m.error));
    }
  });

  const getNode = (path, offset = 0, limit = 200) => request("getNode", { path, offset, limit });
  const getNodes = (paths) => request("getNodes", { paths });
  const describeType = (name) => request("describeType", { name });
  const createInstance = (name) => request("createInstance", { name });
  const patch = (ops, label) => request("patch", { ops, label });
  const search = (query, path = "", limit = 200) => request("search", { query, path, limit });

  // ---- state -------------------------------------------------------------------------------
  const nodes = new Map();      // path -> NodeInfo (arrays: children of the pages loaded so far)
  const types = new Map();      // red type name -> TypeDescription
  let info = null;
  let selected = "";
  const expanded = new Set([""]);
  let mode = "tree";
  let opening = !sidebar && !treeOnly; // true until onDocument has decided the view; a selection from another page waits
  let revealing = false;        // a node to open at arrived while opening: show the tree, not the file's own view
  let table = null;             // { path, type, entryType, keys } when the file is a localization table
  let atlas = null;             // { slots, slot, parts, image } when the file is an inkTextureAtlas (see the atlas section)
  // "table" and "atlas" replace the tree; "texture" is the tree with the image above the grid.
  const isSpecial = () => mode === "table" || mode === "atlas" || mode === "mesh" || mode === "anims" || mode === "sector";
  // The file's own view, which the header button switches to and from the tree: table, atlas, mesh (3D) or anims.
  let home = null;
  const HomeLabels = { table: "Table", atlas: "Atlas", mesh: "3D", anims: "Animations", sector: "3D" };

  const status = (text, kind = "") => { const s = $("status"); s.textContent = s.title = text; s.className = kind; };
  // What the animation view says goes with the next click or key once it has been up a few seconds, so it never reads as about a later change.
  const said = (text, kind, detail) => {
    status(text, kind);
    if (detail) $("status").title = detail;
    const at = Date.now();
    const clear = () => {
      if (Date.now() - at < 4000 && $("status").textContent === text) return;
      for (const type of ["pointerdown", "keydown"]) document.removeEventListener(type, clear, true);
      if ($("status").textContent === text) status("");
    };
    for (const type of ["pointerdown", "keydown"]) document.addEventListener(type, clear, true);
  };
  const join = (a, b) => (a ? `${a}.${b}` : b);
  const isCompiled = (path) => /(^|\.)compiledData(\.|$)/.test(path);
  const typeOf = async (name) => { if (!types.has(name)) types.set(name, await describeType(name)); return types.get(name); };

  async function fetchNode(path, append = false) {
    const have = nodes.get(path);
    const offset = append && have && have.total !== null ? have.children.length : 0;
    const n = await getNode(path, offset);
    if (append && have && have.children) {
      have.children.push(...n.children);
      have.value = n.value;
      return have;
    }
    nodes.set(path, n);
    return n;
  }

  // ---- document ----------------------------------------------------------------------------
  /**
   * Opening a file waits for REDbridge, a few seconds when it has just started: after a moment the page says so (the
   * owner, 2026-12-18: a tab stood still with nothing on it). The first drawing takes the note away.
   */
  let openNote = null;
  const openTimer = sidebar ? 0 : setTimeout(() => {
    openNote = waitNote("Opening the file…");
    $("grid").replaceChildren(openNote);
  }, 300);
  const openDone = () => {
    clearTimeout(openTimer);
    openNote?.remove();
    openNote = null;
  };

  /** The open file is the game's own copy. */
  let game = false;
  const showSize = () => {
    $("size").textContent = `${info.bytes.toLocaleString()} B` + (info.embeddedFiles ? `, ${info.embeddedFiles} embedded` : "") + (game ? "  ·  game copy, read-only" : "");
  };

  async function onDocument(m) {
    info = m.info;
    columnWidths = m.columns && typeof m.columns === "object" ? { ...m.columns } : {};
    $("file").textContent = m.file;
    $("type").textContent = m.info.type;
    game = !!m.game;
    showSize();
    // A game file is read-only here; Add to Project makes the copy that can be edited (the owner, 2026-11-20).
    $("addToProject").hidden = sidebar || !m.game;
    document.title = m.file;
    if (sidebar) {
      // The grid only, on whatever the editor has selected. Table and atlas files show their selected node too.
      mode = "tree";
      table = null;
      atlas = null;
      selected = m.selected ?? "";
      shownPath = selected || "(root)";
      await reloadAll("open");
      return;
    }
    if (treeOnly) {
      // The tree, at whatever the editor has selected; the file's own view stays in the editor.
      // Its file kept in the page's state, so the tab comes back on it after a window reload.
      if (m.uri) vscode.setState({ ...(vscode.getState() ?? {}), uri: m.uri });
      mode = "tree";
      home = null;
      table = null;
      atlas = null;
      selected = m.selected ?? "";
      shownPath = selected || "(root)";
      if (selected) expandTo(selected);
      await reloadAll("open");
      if (selected) await revealInTree(selected);
      return;
    }
    opening = true;
    table = await detectTable().catch(() => null);
    atlas = table ? null : await detectAtlas().catch((e) => { status(e.message, "error"); return null; });
    opening = false;
    if (table || atlas) {
      mode = home = table ? "table" : "atlas";
      $("view").hidden = false;
    } else if (info.type === "CMesh" && window.REDcodeMesh) {
      // A mesh opens on the 3D view; the tree is one click away.
      mode = home = "mesh";
      $("view").hidden = false;
    } else if (info.type === "worldStreamingSector" && window.REDcodeMesh?.mountSector) {
      // A streaming sector opens in 3D, read-only; the tree, which edits it, is one click away.
      mode = home = "sector";
      $("view").hidden = false;
    } else if ((info.type === "animAnimSet" || info.type === "workWorkspotResource") && window.REDcodeMesh) {
      // An .anims opens on its animations, played on the rig; a workspot on its entries, played on a body or on V
      // (the phone scene's PS0). The tree is one click away.
      mode = home = "anims";
      $("view").hidden = false;
    } else if (info.type === "CBitmapTexture") {
      // A texture: the image above the grid, and the setup fields selected, since they are what gets edited.
      mode = "texture";
      if (!revealing) {
        selected = "setup";
        expanded.add("setup");
      }
    }
    if (revealing) {
      revealing = false;
      if (isSpecial()) mode = "tree";
    }
    await reloadAll("open");
  }

  /** A JsonResource whose root.Data is a localization entries class gets the table view. */
  async function detectTable() {
    if (info.type !== "JsonResource") return null;
    const data = await getNode("root.Data");
    if (!/^localizationPersistence\w*Entries$/.test(data.type)) return null;
    const entries = await getNode("root.Data.entries", 0, 1);
    const desc = await typeOf(entries.type);
    const entryType = desc.elementType;
    const entryDesc = entryType ? await typeOf(entryType) : null;
    const fields = (entryDesc?.properties ?? []).map((p) => p.name);
    const keys = fields.filter((f) => f !== "femaleVariant" && f !== "maleVariant");
    return { path: "root.Data.entries", type: data.type, entryType, keys, fields };
  }

  async function reloadAll(reason) {
    nodes.clear();
    if (reason === "save" || reason === "revert" || reason === "edit") {
      textureEl = null;
      // A clip rebuilt by the Edit panel (AE2): the view comes back where it was, camera, clip and moment.
      if (reason === "edit") keptAnimState = meshView?.state?.() ?? null;
      meshShown = false; // export again, so the 3D view shows the saved file
    }
    try {
      await fetchNode("");
      renderTree();
      await render(true);
      if (reason === "disk") await readMeshAgain();
      if (reason === "edit") said("Rebuilt from its steps", "");
      else status(reason === "open" ? "" : reason === "disk" ? "Read again: the file changed on disk" : `Reloaded after ${reason}`);
    } catch (e) {
      status(e.message, "error");
    }
  }

  /** Draws the main pane for the current mode. */
  async function render(force = false) {
    openDone();
    document.body.classList.toggle("table-mode", mode === "table");
    document.body.classList.toggle("atlas-mode", mode === "atlas");
    document.body.classList.toggle("mesh-mode", mode === "mesh" || mode === "anims" || mode === "sector");
    $("view").textContent = isSpecial() ? "Tree" : HomeLabels[home] ?? "Tree";
    // To Tab: on the tree of a file that has a view of its own (a sector's 3D, a mesh, a table), the tree moves to its own tab.
    $("toTab").hidden = sidebar || treeOnly || !home || isSpecial();
    // The 3D view stays while the tree shows (the owner, 2026-11-20: Show in Tree lost the camera and the
    // coarser sectors); it is built again only after a save or revert, or for another body.
    const in3d = mode === "mesh" || mode === "anims" || mode === "sector";
    $("view3d").hidden = !in3d;
    if (in3d && meshShown && view3dLabel) $("propsLabel").textContent = view3dLabel;
    if (mode === "table") {
      if (pendingRow !== null) await showPendingRow();
      else await renderTable();
    } else if (mode === "atlas") {
      await renderAtlas();
    } else if (mode === "mesh") {
      await renderMesh();
      // An appearance asked for while the tree showed (REDcodeApi.openMesh): the kept view shows it.
      if (pendingAppearance !== null && meshView?.showAppearance) {
        meshView.showAppearance(pendingAppearance);
        pendingAppearance = null;
      }
    } else if (mode === "anims") {
      await renderAnims();
      // An animation asked for while the tree showed: the kept view goes to it.
      if (pendingAnimation && meshView?.showAnimation) {
        const name = pendingAnimation;
        const playSet = pendingPlaySet;
        pendingAnimation = null;
        pendingPlaySet = false;
        meshView.showAnimation(name, { playSet });
      }
    } else if (mode === "sector") {
      await renderSector();
      // An entry asked for while the tree showed (REDcodeApi.openSector): the kept view picks it.
      if (pendingSectorEntry !== null && meshView?.selectEntry) {
        const entry = pendingSectorEntry;
        pendingSectorEntry = null;
        meshView.selectEntry(entry);
      }
    } else {
      // The Properties view draws the selection the host gave it; sending it back would make the editor draw the grid.
      // The tree on its own redraws quietly too: only a click there moves the editor's 3D view.
      await select(selected, force, sidebar || treeOnly);
    }
  }

  /** Redraws the main pane of the current mode after an edit. */
  async function rerender() {
    if (mode === "table") await renderTable();
    else if (mode === "atlas") await renderAtlas();
    else if (mode === "mesh" || mode === "anims" || mode === "sector") return; // these show the saved file; they reload after a save
    else await renderGrid();
  }

  // ---- mesh view (CMesh) ----------------------------------------------------------------------
  // The extension exports the saved file to a .glb in its cache (REDbridge's project.export) and sends
  // the bytes; the bundled viewer (media/mesh/viewer.js) draws them. Unsaved edits show after a save.
  let meshView = null;
  let meshShown = false;
  /** The label over the 3D view, put back when the view shows again after the tree. */
  let view3dLabel = "";
  /** The 3D view being built, so a render while it is under way waits for it rather than starting another. */
  let meshMounting = null;

  function disposeMesh() {
    meshView?.dispose();
    meshView = null;
    meshShown = false;
  }

  /**
   * Runs build once at a time. Found 2026-11-20 in the sector view: two renders close together (the
   * document sent twice) each mounted a view, the second reused the host's loader of the first, which
   * then had nothing left to send, so the sector showed its markers and no meshes.
   */
  function mountOnce(build) {
    if (meshShown) return Promise.resolve();
    if (!meshMounting) meshMounting = build().finally(() => { meshMounting = null; });
    return meshMounting;
  }

  /** Mounts the 3D view once; an undo or an edit keeps it (and its camera), a save or revert builds it again. */
  /** REDcodeApi.openMesh's appearance for a view not up yet (REDcode issue #38). */
  let pendingAppearance = null;

  function renderMesh() {
    return mountOnce(buildMesh);
  }

  /** How the mesh view looked (camera, level of detail, hidden parts), for one built again after a change on disk. */
  let keptMeshState = null;
  /** A look asked for that the view did not know, waiting a few seconds for the file that has it. */
  let newLook = null;

  /**
   * Another tool changed the mesh on disk (REDcode issue #59): the view that is up takes the new looks where it is, and
   * is built again, with its camera, only when the shape changed too.
   */
  async function readMeshAgain() {
    if (meshMounting) await meshMounting.catch(() => undefined);
    if (home !== "mesh" || !meshShown || !meshView?.setAppearances) return;
    const { appearances } = await request("meshLooks");
    await meshView?.setAppearances?.(appearances);
    if (newLook && Date.now() < newLook.until && meshView?.showAppearance(newLook.name)) newLook = null;
    const { changed } = await request("meshShape");
    if (!changed || !meshView?.state) return;
    keptMeshState = meshView.state() ?? null;
    meshShown = false;
    if (mode === "mesh") await renderMesh();
  }

  /**
   * The note a 3D view shows while its file is read and exported: a spinner, what it is doing, the seconds so far and a
   * moving bar, so a half-minute wait is seen to be working (the owner, 2026-12-15). The host names the step with
   * "waitStep"; the note goes when the view replaces it.
   */
  let waitStep = null;
  function waitNote(text) {
    const note = el("div", "note waitnote");
    note.setAttribute("role", "status");
    const line = el("div", "waitline");
    const step = el("span", "", text);
    const time = el("span", "waittime");
    line.append(el("span", "makespin"), step, time);
    const bar = el("div", "waitbar");
    bar.appendChild(el("div", "fill"));
    note.append(line, bar);
    const t0 = Date.now();
    const tick = setInterval(() => {
      if (!note.isConnected) return clearInterval(tick);
      time.textContent = `${Math.round((Date.now() - t0) / 1000)} s`;
    }, 1000);
    waitStep = step;
    return note;
  }

  async function buildMesh() {
    if (meshShown) return;
    const grid = $("view3d");
    disposeMesh();
    $("propsLabel").textContent = view3dLabel = `${info.type}  ·  3D`;
    grid.replaceChildren(waitNote("Exporting the mesh…"));
    try {
      const payload = await request("meshPayload");
      const source = payload.json ? { json: payload.json } : { data: base64ToBuffer(payload.data) };
      // Kept in the page's state, so a window reload comes back on the appearance shown; one asked for wins.
      const keepLook = (look) => vscode.setState({ ...(vscode.getState() ?? {}), look });
      const appearance = pendingAppearance ?? vscode.getState()?.look;
      if (pendingAppearance !== null) keepLook(pendingAppearance);
      pendingAppearance = null;
      meshView = await window.REDcodeMesh.mount(grid, source, payload.dirty ? "Shows the saved file; save to see your edits" : "", {
        appearances: payload.appearances,
        appearance,
        state: keptMeshState ?? undefined,
        onAppearance: keepLook,
        light: payload.light,
        onLight: (settings) => vscode.postMessage({ type: "light", settings }),
        sideWidth: payload.sideWidth,
        onSideWidth: (width) => vscode.postMessage({ type: "sideWidth", width }),
        log: (line) => vscode.postMessage({ type: "log", label: line }),
        // A tool's actions on a clicked part (openModel's partActions, REDcode issue #57): the point in the mesh's own axes.
        partActions: payload.partActions ?? [],
        space: "game",
        onPartAction: (pick) => vscode.postMessage({ type: "partAction", pick }),
        materials: payload.materialProvider ? (appearance, materials) => request("renderMaterials", { appearance, materials }) : undefined,
        actions: [
          ...(payload.findItems ? [{ label: "Find Items", title: "The TweakDB item records whose look shows this mesh, the appearance shown first", run: (appearance) => request("findItems", { appearance }) }] : []),
          { label: "Open in EDGEmat", title: "Change this mesh's materials in EDGEmat, the EDGE material editor, with the appearance shown open", run: (appearance) => request("openInEdgemat", { appearance }) },
        ],
      });
      meshShown = true;
      keptMeshState = null;
      status(payload.cached ? "" : `Exported to ${payload.path}`);
    } catch (e) {
      grid.replaceChildren(el("div", "error", `Could not show the mesh: ${e.message}`));
    }
  }

  // ---- sector (worldStreamingSector) ------------------------------------------------------------
  // The sector in 3D, read-only (docs/design/sector-view.md): the host reads it with REDbridge's sector.nodes,
  // exports each mesh once and streams them over; a click on a thing selects its node data entry.
  let pendingSectorEntry = null;
  /** What tools asked of the sector view while it was being built (REDcode issue #35), answered once it is up. */
  let pendingAsks = [];
  /** Tools' overlays, buttons and sections that came after the payload and before the view was up. */
  let missedThings = [];
  let pendingScriptLine = null;

  /** Show in Tree came from one copy of an instanced mesh: { path, copy }, for the entry's copies section to mark. */
  let pendingCopy = null;

  function renderSector() {
    return mountOnce(buildSector);
  }

  /**
   * A path selected in another page's tree (To Tab, the Tree view): the sector view selects the things it belongs
   * to, quietly, so the tree keeps its own deeper path. Moving within the same entry leaves the view alone.
   */
  async function followInSector(path) {
    if (!meshView?.selectEntry || !/^(nodeData\.Data|nodes)\.\d+(\.|$)/.test(path)) return;
    try {
      const entries = await request("sectorEntriesOf", { paths: [path] });
      const key = entries.join(",");
      if (!entries.length || key === followedEntries || mode !== "sector") return;
      followedEntries = key;
      meshView.selectEntry(entries.length === 1 ? entries[0] : entries, { quiet: true });
    } catch (e) {
      status(e.message, "error");
    }
  }

  async function buildSector() {
    if (meshShown) return;
    const grid = $("view3d");
    disposeMesh();
    $("propsLabel").textContent = view3dLabel = `${info.type}  ·  3D`;
    grid.replaceChildren(waitNote("Reading the sector…"));
    try {
      const payload = await request("sectorPayload");
      // The payload has the tools' things as they are now; what they send from here to the mount is kept for it.
      missedThings = [];
      const select = pendingSectorEntry ?? undefined;
      pendingSectorEntry = null;
      meshView = await window.REDcodeMesh.mountSector(grid, {
        sector: payload.sector,
        load: (coarser) => request("sectorLoad", { coarser }),
        // The Properties view follows what is picked; the tree stays where it was until Show in Tree.
        picked: (path) => { followedEntries = ""; if (path) vscode.postMessage({ type: "selected", path }); },
        showInTree: (path, copy) => {
          pendingCopy = Number.isInteger(copy) ? { path, copy } : null;
          remember(selected, path);
          selected = path;
          mode = "tree";
          void render(true).then(() => revealInTree(path));
        },
        select,
        // Where this tab was left, kept in the page's state: a window reload comes back to the place and the selection.
        restore: vscode.getState()?.sector,
        onPlace: (place) => vscode.setState({ ...(vscode.getState() ?? {}), sector: place }),
        // The picked thing's materials (docs/design/sector-materials.md).
        meshInfo: (mesh) => request("sectorMeshInfo", { mesh }),
        render: (mesh, appearance) => request("sectorRender", { mesh, appearance }),
        action: (action, mesh, appearance) => request("sectorAction", { action, mesh, appearance }),
        // The selected list's actions for many things (docs/design/sector-selection.md).
        addMeshes: (meshes) => request("sectorAction", { action: "addMeshes", meshes }),
        copy: (text) => request("sectorAction", { action: "copy", text }),
        sideWidth: payload.sideWidth,
        onSideWidth: (width) => vscode.postMessage({ type: "sideWidth", width }),
        // Sector scripts (docs/design/sector-scripts.md): the host's menu, and Stop.
        scripts: (entries, ids) => request("sectorScripts", { entries, ids }),
        // Sector layers L3: the picked panel's Links, a layer's thing in its own tab, a file a thing uses.
        links: (sector, entry) => request("sectorLinks", { sector, entry }),
        showAd: (sector, entry) => request("sectorShowAd", { sector, entry }),
        openAt: (sector, entry, copy) => request("sectorOpenAt", { sector, entry, copy }),
        openFile: (path) => request("sectorFile", { path }),
        // Every sector of the game that places the thing's mesh (docs/design/sector-overlaps.md, W3).
        findCopies: (mesh, sector, entry, copy) => request("findCopies", { mesh, sector, entry, copy }),
        stopScript: () => request("sectorScriptStop"),
        // Sector layers (docs/design/sector-layers.md): find them, turn them on, open one.
        overlaps: (options) => request("sectorOverlaps", { options }),
        buildWorldIndex: () => request("worldIndexBuild", {}, false),
        layers: (paths, full) => request("sectorLayers", { layers: paths, full }),
        openSector: (path) => request("sectorOpen", { path }),
        // Show in Game, and each pick sent along to EDGEbuilder in the game (docs/design/sector-tools.md, L1).
        showInGame: payload.showInGame ? (sector, entry, how) => request("sectorGame", { sector, entry, how }) : undefined,
        // Other tools' overlays, and what the modder picks and selects, for them (docs/design/sector-plugins.md).
        tools: {
          overlays: payload.overlays ?? [],
          panels: payload.panels ?? [],
          act: (tool, action, thing, things, left) => vscode.postMessage({ type: "sectorToolAct", tool, action, thing, things, left }),
          use: (tool, row, button) => vscode.postMessage({ type: "sectorToolUse", tool, row, button }),
          look: (mesh, appearance, file) => request("sectorRender", { mesh, appearance, file, look: true }, false),
          picked: (thing) => vscode.postMessage({ type: "sectorPicked", thing }),
          selected: (count) => vscode.postMessage({ type: "sectorSelected", count }),
          moved: (phase, handles, items) => vscode.postMessage({ type: "sectorMoved", phase, mode: handles, items }),
          meshes: (meshes) => vscode.postMessage({ type: "sectorToolMeshes", meshes }),
          shown: (overlay, on) => vscode.postMessage({ type: "sectorOverlayShown", overlay, on }),
          answer: (ask, value, error) => vscode.postMessage({ type: "sectorAnswer", ask, value, error }),
        },
        // The Properties tab: what the selection shares, set on all of it (the host asks first).
        props: (entries) => request("sectorProps", { entries }),
        setProp: (entries, propTarget, property, value) => request("sectorPropsSet", { entries, propTarget, property, value }),
        // The Overlaps tab's ghost tint, the modder's own.
        ghostTint: payload.ghostTint,
        onGhostTint: (hex) => vscode.postMessage({ type: "ghostTint", hex }),
        log: (line) => vscode.postMessage({ type: "log", label: line }),
        light: payload.light,
        onLight: (settings) => vscode.postMessage({ type: "light", settings }),
        sideWidth: payload.sideWidth,
        onSideWidth: (width) => vscode.postMessage({ type: "sideWidth", width }),
        say: (message) => status(message, "error"),
      });
      meshShown = true;
      for (const a of [...missedThings.splice(0), ...pendingAsks.splice(0)]) meshView?.receive?.(a);
      if (pendingScriptLine && meshView?.receive) {
        meshView.receive(pendingScriptLine);
        pendingScriptLine = null;
      }
      if (payload.dirty) status("Shows the saved file; save to see your edits");
    } catch (e) {
      grid.replaceChildren(el("div", "error", `Could not show the sector: ${e.message}`));
    }
  }

  // ---- animations (animAnimSet) ----------------------------------------------------------------
  // The extension exports the saved file to a .glb in its cache and sends the skeleton and the list.
  // Each animation's keys come when it is picked, since the export can be hundreds of MB.
  let pendingAnimation = null;
  /** The animation view's camera, clip and moment, kept across a rebuild from the Edit panel. */
  let keptAnimState = null;
  /** With pendingAnimation: play its synced set too (REDcodeApi.openAnimation's set). */
  let pendingPlaySet = false;

  function renderAnims() {
    return mountOnce(buildAnims);
  }

  async function buildAnims() {
    if (meshShown) return;
    const grid = $("view3d");
    disposeMesh();
    $("propsLabel").textContent = view3dLabel = `${info.type}  ·  Animations`;
    grid.replaceChildren(
      waitNote(info.type === "workWorkspotResource" ? "Finding the workspot's clips in its sets. The first time can take half a minute…" : "Exporting the animations, which can take a minute for a large file…"),
    );
    try {
      const payload = await request("animsPayload");
      const initial = pendingAnimation ?? undefined;
      const playSet = pendingPlaySet;
      pendingAnimation = null;
      pendingPlaySet = false;
      meshView = await window.REDcodeMesh.mountAnimations(grid, {
        skeleton: base64ToBuffer(payload.skeleton),
        rig: payload.rig,
        animations: payload.animations,
        clip: async (index, rootMotion) => base64ToBuffer(await request("animClip", { index, rootMotion })),
        body: payload.body ? { data: base64ToBuffer(payload.body.data), label: payload.body.label, notes: payload.body.notes ?? [], parts: (payload.body.parts ?? []).map(base64ToBuffer) } : undefined,
        // The body's deformation graph (docs/design/bodies.md, B2): its muscle and twist helpers move as the game moves them.
        deform: payload.deform,
        // Use in Timeline: a clip of this file onto the made clip's timeline in another tab; and this page's own timeline, told to the host.
        useInTimeline: (clip) => request("animsUseInTimeline", { clip }),
        timelineHere: () => vscode.postMessage({ type: "timelineHere" }),
        // TL10: copy and paste across clips, the copy kept by the host for every animation tab.
        clipboard: { put: (copy) => request("animsCopy", { animCopy: copy }), get: () => request("animsPaste"), place: () => request("animsPaste", { what: "place" }) },
        // The game clip search (the clip index, built once on the modder's word) and a found clip in its own tab.
        clipSearch: (query) => request("clipSearch", { query, rig: payload.rig }),
        buildClipIndex: () => request("clipIndexBuild", {}, false),
        openGameClip: (set, clip) => request("openGameClip", { set, clip }),
        // PS3: an item for the Props lane (TweakDB and a slot, in VS Code's own list), and the mesh it shows.
        pickItem: (item) => request("animsItemPick", { item }, false),
        itemMesh: (item) => request("animsItemMesh", { item }, false),
        bodyNote: payload.bodyNote,
        rootMotion: !!payload.rootMotion,
        gameFov: payload.gameFov,
        light: payload.light,
        onLight: (settings) => vscode.postMessage({ type: "light", settings }),
        sideWidth: payload.sideWidth,
        onSideWidth: (width) => vscode.postMessage({ type: "sideWidth", width }),
        initial,
        // AT2: Generate with Uthana, and clips from a .glb, as new clips or in place of the one shown.
        make: payload.make
          ? { why: payload.make.why, game: !!payload.make.game, made: payload.make.made, from: payload.make.from, rigs: payload.make.rigs, rig: payload.make.rig, run: (make) => request("animsMake", { make }) }
          : undefined,
        restore: (() => { const k = keptAnimState; keptAnimState = null; return k ?? undefined; })(),
        // AE2: a made clip's edit steps (docs/design/animation-editor.md).
        edit: { info: () => request("animsEditInfo"), clip: async (source) => base64ToBuffer(await request("animsEditClip", { source: source ?? null })), apply: (steps) => request("animsEdit", { steps }), draft: (steps) => vscode.postMessage({ type: "animsEditDraft", steps }), undo: () => request("animsEditUndo"), redo: () => request("animsEditRedo"), blender: () => request("animsBlender"), exit: () => request("animsExit", {}, false), handPose: (pose, side) => request("animsHandPose", { pose, side }) },
        // PM1: a second person for a made clip (docs/design/pair-mode.md).
        pair: payload.make?.made
          ? {
              info: () => request("animsPair", { act: "info" }),
              add: () => request("animsPair", { act: "add" }, false),
              person: async (withBody) => {
                const r = await request("animsPair", { act: "person", withBody });
                return { ...r, glb: base64ToBuffer(r.glb), body: r.body ? { data: base64ToBuffer(r.body.data), label: r.body.label, notes: r.body.notes ?? [], parts: (r.body.parts ?? []).map(base64ToBuffer) } : undefined };
              },
              change: (change) => request("animsPair", { act: "change", change }),
              lead: () => request("animsPair", { act: "lead" }),
              open: (state) => request("animsPair", { act: "open", state }),
              body: (pair) => request("animsPair", { act: "body", pair }, false),
              match: () => request("animsPair", { act: "match" }, false),
              game: () => request("animsPair", { act: "game" }, false),
              remove: () => request("animsPair", { act: "remove" }, false),
            }
          : undefined,
        // A lip sync set: its character's lines in the Lip Sync editor, at the shown clip's line.
        lipSync: payload.lipSync ? (clip) => request("animsLipSync", { clip }).catch((e) => status(e.message, "error")) : undefined,
        note: payload.dirty ? "Shows the saved file; save to see your edits" : "",
        say: (message, plain, detail) => said(message, plain ? "" : "error", detail),
        // A3: the synced set of the picked clip, listed, placed and loaded by the host.
        set: {
          list: (clip) => request("animsSet", { clip }),
          place: (clip, include) => request("animsSetPlace", { clip, include }),
          member: async (index) => {
            const r = await request("animsMember", { index });
            return {
              skeleton: base64ToBuffer(r.skeleton),
              clip: base64ToBuffer(r.clip),
              body: r.body ? { data: base64ToBuffer(r.body.data), label: r.body.label, notes: r.body.notes ?? [], parts: (r.body.parts ?? []).map(base64ToBuffer) } : undefined,
              bodyNote: r.bodyNote,
            };
          },
        },
        playSet,
        // PS1: Make for V, the clip shown (or a workspot's walk; the host asks which) as a new clip for V.
        // A game clip is view-only: a copy of it to edit, on EDGEanim's Desk or in the open project.
        copy: payload.copy ? { why: payload.copy.why, title: payload.copy.title, run: (clip) => request("animsEditCopy", { clip: clip ?? null }, false) } : undefined,
        makeForV: payload.makeForV ? (clip) => request("animsMakeForV", { clip: clip ?? null }, false) : undefined,
        // PS0: a workspot's entry tree, the bodies it can play on (V's fitted), and its walk as the game plays it.
        workspot: payload.workspot
          ? {
              ...payload.workspot,
              setBody: async (body) => {
                await request("workspotBody", { body });
                disposeMesh();
                void render(true);
              },
            }
          : undefined,
      });
      meshShown = true;
      status(payload.cached ? "" : `Exported to ${payload.path}`);
    } catch (e) {
      grid.replaceChildren(el("div", "error", `Could not show the animations: ${e.message}`));
    }
  }

  function base64ToBuffer(b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes.buffer;
  }

  // ---- tree --------------------------------------------------------------------------------
  function renderTree() {
    const root = $("treeRoot");
    root.replaceChildren();
    const n = nodes.get("");
    if (!n) return;
    for (const c of n.children ?? []) root.appendChild(treeRow("", c));
  }

  function treeRow(parentPath, child) {
    const path = join(parentPath, child.name);
    const li = el("li");
    li.dataset.path = path;
    const row = el("div", "row" + (path === selected ? " selected" : "") + (isCompiled(path) ? " compiled" : ""));
    const canExpand = child.kind !== "value" && child.kind !== "null";
    const toggle = el("span", "toggle", canExpand ? (expanded.has(path) ? "▾" : "▸") : "");
    const name = el("span", "name", child.name);
    // A FixedPoint (a world position's x, y or z) in metres, not its type's name.
    const fixed = child.type === "FixedPoint" && child.preview === child.type ? bitsOf(child.value) : null;
    const preview = el("span", "preview", fixed === null ? child.preview : `${metresText(fixed)} m`);
    if (PlaceTypes[child.type] !== undefined && child.preview === child.type) placeLater(path, child.type, preview);
    row.append(toggle, name, preview);
    row.title = `${path}\n${child.type}`;
    row.addEventListener("click", (e) => { e.stopPropagation(); void select(path); });
    // A sector's node, or a cooked node's inner record: the way back to the things that place it (sector layers, L3).
    if (home === "sector" && /^nodes\.\d+(\.Data\.buffer\.Data\.InnerNodes\.\d+)?$/.test(path)) {
      row.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        e.stopPropagation();
        treeMenu(e, [{ label: "Select Placements in 3D", run: () => selectPlacements(path) }]);
      });
    } else if (has3d() && /^nodeData\.Data\.\d+$/.test(path)) {
      // A node data entry: the thing it places, picked in the 3D view (all its copies when it has some: the grid's link).
      row.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        e.stopPropagation();
        treeMenu(e, [{ label: "Show in 3D", run: () => showIn3d(Number(child.name)) }]);
      });
    }
    toggle.addEventListener("click", async (e) => {
      e.stopPropagation();
      if (!canExpand) return;
      if (expanded.has(path)) { expanded.delete(path); } else { expanded.add(path); }
      li.replaceWith(treeRow(parentPath, child));
    });
    li.appendChild(row);
    if (canExpand && expanded.has(path)) {
      li.appendChild(childList(path));
    }
    return li;
  }

  function childList(path) {
    const ul = el("ul", "tree");
    const n = nodes.get(path);
    if (!n) {
      ul.appendChild(el("li", "loading", "loading"));
      fetchNode(path).then(() => { const li = ul.parentElement; if (li) li.replaceChild(childList(path), ul); }).catch((e) => status(e.message, "error"));
      return ul;
    }
    for (const c of n.children ?? []) ul.appendChild(treeRow(path, c));
    if (n.total !== null && n.children.length < n.total) {
      const more = el("li", "more", `${(n.total - n.children.length).toLocaleString()} more`);
      more.addEventListener("click", async (e) => { e.stopPropagation(); await fetchNode(path, true); const li = ul.parentElement; if (li) li.replaceChild(childList(path), ul); });
      ul.appendChild(more);
    }
    return ul;
  }

  /** Re-renders the subtree containing a path after an edit, keeping expansion. */
  async function refreshTreeFrom(path) {
    const parent = path.includes(".") ? path.slice(0, path.lastIndexOf(".")) : "";
    nodes.delete(parent);
    await fetchNode(parent);
    if (parent === "") { renderTree(); return; }
    const li = document.querySelector(`li[data-path="${CSS.escape(parent)}"]`);
    if (!li) { renderTree(); return; }
    const grand = parent.includes(".") ? parent.slice(0, parent.lastIndexOf(".")) : "";
    const gn = nodes.get(grand);
    const child = gn?.children?.find((c) => join(grand, c.name) === parent);
    if (child) li.replaceWith(treeRow(grand, child)); else renderTree();
  }

  function expandTo(path) {
    const parts = path.split(".");
    let p = "";
    for (const part of parts) { p = join(p, part); expanded.add(p); }
    renderTree();
  }

  /**
   * expandTo, but it first loads the pages of long arrays on the way until the row is there, then scrolls
   * to it (found 2026-11-20: Show in Tree on nodeData.Data.729 stopped at the first 200 entries).
   */
  /** A small menu at the mouse, for the tree. */
  function treeMenu(e, items) {
    document.querySelector(".treemenu")?.remove();
    const menu = el("div", "treemenu");
    for (const it of items) {
      const b = el("button", "", it.label);
      b.addEventListener("click", () => { menu.remove(); it.run(); });
      menu.appendChild(b);
    }
    menu.style.left = `${e.clientX}px`;
    menu.style.top = `${e.clientY}px`;
    document.body.appendChild(menu);
    const close = (ev) => { if (!menu.contains(ev.target)) { menu.remove(); document.removeEventListener("pointerdown", close, true); } };
    document.addEventListener("pointerdown", close, true);
  }

  /** The entries that place a node (or a cooked node's inner record), selected in the 3D view. */
  async function selectPlacements(path) {
    try {
      const entries = await request("sectorPlacements", { path });
      if (!entries || !entries.length) { status("Nothing in this sector places it", "error"); return; }
      await showIn3d(entries);
      status(`${entries.length} placement${entries.length === 1 ? "" : "s"} selected`);
    } catch (err) {
      status(err.message, "error");
    }
  }

  /**
   * Things selected and framed in the sector's 3D view: entries, or an instanced entry's copies as "entry.copy".
   * The tree in its own tab asks the editor, which goes to its 3D view (the owner's RC14 run, 2026-12-04: no way
   * from a copy in the tree to the copy in 3D).
   */
  async function showIn3d(entry) {
    if (treeOnly) {
      await request("sectorShow3d", { target: entry }).catch((e) => status(e.message, "error"));
      return;
    }
    if (home !== "sector") return;
    pendingSectorEntry = entry;
    mode = "sector";
    await render(true);
  }

  /** A link that selects things in the sector's 3D view, for the tree's grid. */
  function link3d(label, entry, tip) {
    const b = el("button", "link", label);
    b.title = tip;
    b.addEventListener("click", () => void showIn3d(entry));
    return b;
  }

  /** Whether the tree's grid can offer 3D links: the editor's own page on a sector, or the tree in a tab of its own. */
  const has3d = () => info?.type === "worldStreamingSector" && !sidebar && (home === "sector" || treeOnly);

  async function revealInTree(path) {
    const parts = path.split(".");
    let parent = "";
    try {
      for (const part of parts) {
        let n = nodes.get(parent) ?? (await fetchNode(parent));
        while (n.total !== null && n.children && !n.children.some((c) => c.name === part) && n.children.length < n.total) {
          const before = n.children.length;
          n = await fetchNode(parent, true);
          if (n.children.length === before) break;
        }
        parent = join(parent, part);
      }
    } catch (e) {
      status(e.message, "error");
    }
    expandTo(path);
    document.querySelector(`#treeRoot li[data-path="${CSS.escape(path)}"] > .row`)?.scrollIntoView({ block: "center" });
  }

  // ---- back and forward through what the tree selected ---------------------------------------
  // The owner's RC14 run (2026-12-04): after opening a copy or a reference, no way back to where you were.
  // Every change of the selection is a step, as in a browser; Back and Forward walk them (Alt+Left, Alt+Right).
  const backSteps = [];
  const forwardSteps = [];
  let travelling = false;
  function remember(from, to) {
    if (travelling || sidebar || from === to) return;
    if (backSteps[backSteps.length - 1] !== from) backSteps.push(from);
    if (backSteps.length > 200) backSteps.shift();
    forwardSteps.length = 0;
    showSteps();
  }
  function showSteps() {
    const b = $("navBack");
    const f = $("navForward");
    if (!b || !f) return;
    b.disabled = !backSteps.length;
    f.disabled = !forwardSteps.length;
    b.title = backSteps.length ? `Back to ${backSteps[backSteps.length - 1] || "(root)"} (Alt+Left)` : "Back (Alt+Left)";
    f.title = forwardSteps.length ? `Forward to ${forwardSteps[forwardSteps.length - 1] || "(root)"} (Alt+Right)` : "Forward (Alt+Right)";
  }
  async function travel(from, to) {
    if (!from.length || mode !== "tree") return;
    const path = from.pop();
    to.push(selected);
    showSteps();
    travelling = true;
    try { void select(path); } finally { travelling = false; }
    await revealInTree(path);
  }
  const goBack = () => travel(backSteps, forwardSteps);
  const goForward = () => travel(forwardSteps, backSteps);
  $("navBack")?.addEventListener("click", () => void goBack());
  $("navForward")?.addEventListener("click", () => void goForward());
  document.addEventListener("keydown", (e) => {
    if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || mode !== "tree") return;
    if (e.key === "ArrowLeft") { e.preventDefault(); void goBack(); }
    else if (e.key === "ArrowRight") { e.preventDefault(); void goForward(); }
  });
  // The mouse's own back and forward buttons.
  document.addEventListener("mouseup", (e) => {
    if (mode !== "tree" || (e.button !== 3 && e.button !== 4)) return;
    e.preventDefault();
    void (e.button === 3 ? goBack() : goForward());
  });
  showSteps();

  // ---- the Properties heading's copy button (the owner, 2026-12-04): the selected path, for another tree's search ----
  const copyPath = $("copyPath");
  /** The path the heading shows, when it shows the selection (not a 3D view's, a search's or a table's heading). */
  const headingPath = () => (selected && $("propsLabel").textContent.startsWith(`${selected}  ·  `) ? selected : null);
  new MutationObserver(() => { copyPath.hidden = headingPath() === null; }).observe($("propsLabel"), { childList: true, characterData: true, subtree: true });
  copyPath.addEventListener("click", () => {
    const p = headingPath();
    if (p) request("copyText", { text: p }).then(() => status(`Copied ${p}`), (e) => status(e.message, "error"));
  });

  // ---- selection and the property grid -------------------------------------------------------
  /** Selects a path and shows it in the grid. silent: the selection came from another page, so do not echo it back. */
  async function select(path, force = false, silent = false) {
    if (path === selected && !force) return;
    if (pendingCopy && pendingCopy.path !== path) pendingCopy = null;
    remember(selected, path);
    selected = path;
    for (const r of document.querySelectorAll("#tree .row.selected")) r.classList.remove("selected");
    const li = document.querySelector(`li[data-path="${CSS.escape(path)}"]`);
    li?.querySelector(":scope > .row")?.classList.add("selected");
    shownPath = path || "(root)";
    if (!silent) vscode.postMessage({ type: "selected", path });
    await renderGrid();
  }

  // Renders are built off-screen and swapped in at the end. A render that was overtaken by a newer one
  // (an edit landing while a save reloads, for example) throws its rows away instead of appending them.
  let renderSeq = 0;
  async function renderGrid() {
    const seq = ++renderSeq;
    const grid = $("grid");
    const rows = [];
    let n;
    try { n = await fetchNode(selected); } catch (e) { if (seq === renderSeq) grid.replaceChildren(el("div", "error", e.message)); return; }
    if (seq !== renderSeq) return;
    // n.readOnly: read from a value REDbridge cannot walk into (src/cr2wValues.ts), so not editable here.
    const readOnly = isCompiled(selected) || !!info?.readOnly || !!n.readOnly;
    if (info?.readOnly && selected === "") {
      rows.push(el("div", "banner", "This is the game's copy and is read-only. Add the file to the project to edit it."));
    } else if (isCompiled(selected)) {
      rows.push(el("div", "banner", "compiledData mirrors components: after parsing they are the same objects, and WolvenKit rebuilds this block from components on save. It is read-only here; edit the component under components."));
    }
    try {
    switch (n.kind) {
      case "class": {
        const desc = await typeOf(n.type).catch(() => null);
        // A FixedPoint picked in the tree: its value in metres above its Bits.
        const bits = n.type === "FixedPoint" ? bitsOf({ Bits: n.children?.find((c) => c.name === "Bits")?.value }) : null;
        if (bits !== null) {
          const row = el("div", "prow");
          row.append(el("span", "pname", "metres"), el("span", "ptype", "Bits ÷ 131,072"), fixedEditor(selected, bits, readOnly));
          rows.push(row);
        }
        for (const c of n.children) rows.push(await propertyRow(selected, c, desc?.properties?.find((p) => p.name === c.name), readOnly));
        break;
      }
      case "array": {
        const desc = await typeOf(n.type).catch(() => null);
        rows.push(arrayToolbar(selected, n, desc, readOnly));
        for (const c of n.children) rows.push(await arrayRow(selected, c, n, readOnly));
        if (n.total !== null && n.children.length < n.total) {
          const more = el("button", "more", `Load ${Math.min(200, n.total - n.children.length)} more of ${n.total.toLocaleString()}`);
          more.addEventListener("click", async () => { await fetchNode(selected, true); await renderGrid(); });
          rows.push(more);
        }
        break;
      }
      case "handle":
      case "buffer":
      case "package":
        for (const c of n.children) rows.push(await propertyRow(selected, c, null, readOnly));
        if (n.kind === "handle" && n.children.length === 0 && !readOnly) rows.push(await handleCreateRow(selected, n));
        break;
      default: {
        const row = el("div", "prow");
        row.append(el("span", "pname", "value"), el("span", "ptype", n.type));
        row.appendChild(await leafEditor(selected, n.type, n.value, readOnly));
        rows.push(row);
      }
    }
    // A sector's nodeData entry: what its nodeIdx and instanceIndex point at, below its own fields (a modder's ask,
    // 2026-11-24: no scrolling between nodeData and nodes).
    if (info?.type === "worldStreamingSector" && n.kind === "class" && /^nodeData\.Data\.\d+$/.test(selected)) {
      const refs = await nodeDataRefs(n);
      // An entry with copies: said above its own transform, which is not where the copies stand.
      if (refs.copies) {
        const banner = el("div", "banner copiesnote", `${refs.copies.count.toLocaleString()} ${refs.copies.count === 1 ? "copy" : "copies"}, each with its own place: this entry's transform is what they are placed from, not where they stand. `);
        const go = el("button", "link", "Show the copies");
        go.addEventListener("click", () => refs.copies.section.scrollIntoView({ block: "start" }));
        banner.appendChild(go);
        rows.unshift(banner);
      }
      // The way to the thing in the 3D view: the entry, or all of its copies.
      if (has3d()) {
        const k = Number(selected.slice(selected.lastIndexOf(".") + 1));
        const count = refs.copies?.count ?? 0;
        const what = count ? Array.from({ length: count }, (_, c) => `${k}.${c}`) : k;
        const bar = el("div", "links3d");
        bar.appendChild(link3d("Show in 3D", what, count ? `Select this entry's ${count.toLocaleString()} ${count === 1 ? "copy" : "copies"} in the 3D view and frame them (#${k}.0 to #${k}.${count - 1}); a copy's own 3D link picks it alone` : `Select #${k} in the 3D view and frame it`));
        rows.unshift(bar);
      }
      rows.push(...refs);
    }
    } catch (e) {
      // A child fetch failed (the bridge went away, for instance): say so instead of an empty grid.
      rows.push(el("div", "error", e.message));
      status(e.message, "error");
    }
    if (seq !== renderSeq) return;
    if (mode === "texture") rows.unshift(textureStage());
    $("propsLabel").textContent = selected ? `${selected}  ·  ${n.type}` : `${n.type}`;
    grid.replaceChildren(...rows);
    // Show in Tree on one copy of an instanced mesh: its row among the copies.
    grid.querySelector(".copies .prow.current")?.scrollIntoView({ block: "center" });
  }

  // ---- texture view (CBitmapTexture) --------------------------------------------------------------
  // The image sits above whatever the grid shows. It is built once and reused across renders, and
  // thrown away after a save so the file's new pixels show.
  let textureEl = null;
  let textureFit = true;
  let texturePixel = false;

  function textureStage() {
    if (textureEl) return textureEl;
    const wrap = el("div", "texwrap");
    const bar = el("div", "toolbar");
    const stage = el("div", "stage" + (textureFit ? " fit" : "") + (texturePixel ? " pixel" : ""));
    const dims = el("span", "dim");
    const fit = el("button", textureFit ? "on" : "", "Fit");
    const one = el("button", textureFit ? "" : "on", "1:1");
    const pixel = el("button", texturePixel ? "on" : "", "Pixels");
    fit.addEventListener("click", () => { textureFit = true; stage.classList.add("fit"); fit.classList.add("on"); one.classList.remove("on"); });
    one.addEventListener("click", () => { textureFit = false; stage.classList.remove("fit"); one.classList.add("on"); fit.classList.remove("on"); });
    pixel.addEventListener("click", () => { texturePixel = !texturePixel; stage.classList.toggle("pixel", texturePixel); pixel.classList.toggle("on", texturePixel); });
    bar.append(fit, one, pixel, dims);
    stage.appendChild(el("div", "note", "Converting the texture…"));
    wrap.append(bar, stage);
    textureEl = wrap;
    request("documentTexture").then((r) => {
      const img = el("img");
      img.alt = $("file").textContent;
      let retried = false;
      img.addEventListener("load", () => { dims.textContent = `${img.naturalWidth} × ${img.naturalHeight}`; });
      img.addEventListener("error", async () => {
        if (!retried && r.png) { retried = true; try { img.src = await request("textureData", { png: r.png }); return; } catch (e) { stage.replaceChildren(el("div", "note", e.message)); return; } }
        stage.replaceChildren(el("div", "note", `The page could not load ${r.png}`));
      });
      img.src = r.src;
      stage.replaceChildren(img);
    }).catch((e) => stage.replaceChildren(el("div", "note", `Could not convert the texture: ${e.message}`)));
    return wrap;
  }

  /** A titled, indented block of rows that points elsewhere in the file, with Show in Tree. */
  function refSection(title, type, path, body) {
    const box = el("div", "refsection");
    const head = el("div", "refhead");
    head.append(el("span", "reftitle", title), el("span", "ptype", type ?? ""));
    if (path) {
      const show = el("button", "link", "Show in tree");
      show.title = path;
      show.addEventListener("click", async () => { await revealInTree(path); void select(path); });
      head.appendChild(show);
    }
    box.append(head, ...body);
    return box;
  }

  /** A number a node's child holds, plain or wrapped. */
  const numberOf = (n, name) => {
    const v = n.children?.find((x) => x.name === name)?.value;
    const shown = v !== null && typeof v === "object" && "$value" in v ? v.$value : v;
    const x = Number(shown);
    return shown === null || shown === undefined || Number.isNaN(x) ? null : x;
  };

  /**
   * The node a nodeData entry's nodeIdx names (its fields, editable as anywhere), and the instance its
   * instanceIndex names in that node's buffer: InnerNodes[i] (the mesh and its settings), and for instanced
   * meshes TransformRanges[i]'s transforms from cookedWorldTransformsBuffer.
   */
  async function nodeDataRefs(entry) {
    const nodeIdx = numberOf(entry, "nodeIdx");
    const inst = numberOf(entry, "instanceIndex");
    if (nodeIdx === null) return [];
    const nodePath = `nodes.${nodeIdx}.Data`;
    const out = [];
    let node;
    try {
      node = await fetchNode(nodePath);
    } catch (e) {
      return [refSection(`nodeIdx ${nodeIdx}`, "", null, [el("div", "error", e.message)])];
    }
    const desc = await typeOf(node.type).catch(() => null);
    const nodeRows = [];
    for (const c of node.children ?? []) nodeRows.push(await propertyRow(nodePath, c, desc?.properties?.find((p) => p.name === c.name), !!info?.readOnly || !!node.readOnly));
    out.push(refSection(`nodeIdx ${nodeIdx} → nodes[${nodeIdx}]`, node.type, nodePath, nodeRows));
    if (inst === null || inst === 4294967295) return out;
    const title = `instanceIndex ${inst}`;
    if (!node.children?.some((c) => c.name === "buffer" && c.kind === "buffer")) {
      out.push(refSection(title, "", null, [el("div", "note", `A ${node.type} keeps no instances in a buffer; instanceIndex has nothing here to point at.`)]));
      return out;
    }
    try {
      const bufPath = `${nodePath}.buffer.Data`;
      const buf = await fetchNode(bufPath);
      const count = buf.children?.find((c) => c.name === "InnerNodes")?.count ?? 0;
      if (!count) {
        out.push(refSection(title, "", null, [el("div", "note", "The node's buffer has no inner nodes.")]));
        return out;
      }
      // The game's rule (as REDbridge's sector.nodes reads it): an index past the inner nodes is the first.
      const i = inst < count ? inst : 0;
      const innerPath = `${bufPath}.InnerNodes.${i}`;
      const inner = await fetchNode(innerPath);
      const body = [];
      if (i !== inst) body.push(el("div", "note", `${inst} is past the ${count} inner nodes, so the first is used.`));
      for (const c of inner.children ?? []) body.push(await propertyRow(innerPath, c, null, true));
      out.push(refSection(`${title} → InnerNodes[${i}]`, inner.type, innerPath, body));
      // An instanced mesh's copies: the inner record's range of the node's transforms, in a section of their own,
      // first (a modder's report, 2026-11-29: the entry's own transform is zero and the copies were far below).
      if (buf.children.some((c) => c.name === "TransformRanges") && node.children.some((c) => c.name === "cookedWorldTransformsBuffer")) {
        const range = await fetchNode(`${bufPath}.TransformRanges.${i}`);
        const from = numberOf(range, "transformIndex");
        const n = numberOf(range, "transformCount");
        if (from !== null && n) await copiesSection(out, `${nodePath}.cookedWorldTransformsBuffer.Data.Transforms`, from, n, `nodes[${nodeIdx}] transforms ${from}${n > 1 ? ` to ${from + n - 1}` : ""}`);
      }
    } catch (e) {
      out.push(refSection(title, "", null, [el("div", "error", e.message)]));
    }
    return out;
  }

  /** Puts a section with an entry's copies first in a nodeData entry's sections, and notes it for the banner. */
  function copiesSection(out, listPath, from, count, where) {
    const body = el("div", "copies");
    const section = refSection(`${count.toLocaleString()} ${count === 1 ? "copy" : "copies"} → ${where}`, "", `${listPath}.${from}`, [body]);
    out.unshift(section);
    out.copies = { count, section };
    const picked = pendingCopy && pendingCopy.path === selected ? pendingCopy.copy : null;
    // A long list waits for a click past the first 100, but the picked copy always shows.
    const fill = async (limit) => {
      const rows = await copyRows(listPath, from, Math.min(count, limit), picked);
      if (count > limit) {
        const more = el("button", "more", `Show all ${count.toLocaleString()} copies`);
        more.addEventListener("click", () => { body.replaceChildren(el("div", "note", "Reading…")); void fill(count); });
        rows.push(more);
      }
      body.replaceChildren(...rows);
      if (picked !== null) body.querySelector(".prow.current")?.scrollIntoView({ block: "center" });
    };
    return fill(picked !== null && picked >= 100 ? count : 100).catch((e) => body.replaceChildren(el("div", "error", e.message)));
  }

  /** Copies' transforms, one row each: its number as the 3D view names it, where (metres), the turn and the scale, with open. */
  async function copyRows(listPath, from, count, picked) {
    const rows = [];
    // One read for the lot: each transform's preview is its place in words (src/cr2wValues.ts, placePreview).
    const page = await getNode(listPath, from, count);
    const f = (x, d = 2) => (Number.isFinite(x) ? String(Number(x.toFixed(d))) : "?");
    // A REDbridge that walks the buffer itself (0.20.0) gives no such preview: the parts, all in one read.
    const parts = new Map();
    if (!(page.children?.[0]?.preview ?? "").startsWith("at ")) {
      const paths = [];
      for (let k = from; k < from + count; k++) paths.push(`${listPath}.${k}`, `${listPath}.${k}.transform`, `${listPath}.${k}.transform.Position`);
      try { for (const n of await getNodes(paths)) parts.set(n.path, n); } catch { /* each row says what it lacks */ }
    }
    for (let k = from; k < from + count; k++) {
      const item = `${listPath}.${k}`;
      try {
        let text = page.children?.find((c) => c.name === String(k))?.preview ?? "";
        if (!text.startsWith("at ")) {
          const scale = parts.get(item)?.children?.find((c) => c.name === "scale")?.value;
          const q = parts.get(`${item}.transform`)?.children?.find((c) => c.name === "Orientation")?.value;
          const p = parts.get(`${item}.transform.Position`);
          if (!p) throw new Error("its transform could not be read");
          const at = ["x", "y", "z"].map((a) => (bitsOf(p.children?.find((c) => c.name === a)?.value) ?? NaN) / FixedOne);
          text = `at ${at.map((x) => f(x)).join(", ")} m · turn ${q ? [q.i, q.j, q.k, q.r].map((x) => f(Number(x), 3)).join(", ") : "?"} · scale ${scale ? [scale.X, scale.Y, scale.Z].map((x) => f(Number(x), 3)).join(", ") : "?"}`;
        }
        const open = el("button", "link", "open");
        open.title = `${item}\nThis copy's transform in the tree`;
        open.addEventListener("click", async () => { await revealInTree(item); void select(item); });
        const cell = el("span", "pvalue");
        const id = `${selected.slice(selected.lastIndexOf(".") + 1)}.${k - from}`;
        cell.append(el("span", "copytext", text), open);
        if (has3d() && /^nodeData\.Data\.\d+$/.test(selected)) cell.append(link3d("3D", id, `Select copy ${k - from} (#${id}) in the 3D view and frame it; the entry's other copies show paler`));
        const row = el("div", "prow" + (picked === k - from ? " current" : ""));
        const name = el("span", "pname", `copy ${k - from}`);
        name.title = `#${id} in the 3D view`;
        row.append(name, el("span", "ptype", `[${k}]`), cell);
        rows.push(row);
      } catch (e) {
        rows.push(el("div", "error", `[${k}]: ${e.message}`));
      }
    }
    return rows;
  }

  // ---- world places: FixedPoint, WorldPosition, WorldTransform ---------------------------------
  // A world position keeps x, y and z as FixedPoint: Bits, metres times 2^17. Shown and typed in metres.
  const FixedOne = 131072;
  const bitsOf = (v) => (v && typeof v === "object" && "Bits" in v && Number.isFinite(Number(v.Bits)) ? Number(v.Bits) : null);
  const metresText = (bits) => String(Number((bits / FixedOne).toFixed(4)));

  /** Where each kind of place keeps its WorldPosition, from its own path. */
  const PlaceTypes = { WorldPosition: "", WorldTransform: ".Position", RenderProxyTransform: ".transform.Position" };
  /** Tree rows waiting for their place in words: read together a moment later, one call for all that are shown. */
  let placeQueue = [];
  let placeTimer = null;
  function placeLater(path, type, span) {
    placeQueue.push({ at: `${path}${PlaceTypes[type]}`, type, span });
    if (placeTimer) return;
    placeTimer = setTimeout(async () => {
      placeTimer = null;
      const batch = placeQueue.filter((q) => q.span.isConnected);
      placeQueue = [];
      if (!batch.length) return;
      try {
        const byPath = new Map((await getNodes(batch.map((q) => q.at))).map((n) => [n.path, n]));
        for (const q of batch) {
          const p = byPath.get(q.at);
          const at = ["x", "y", "z"].map((a) => bitsOf(p?.children?.find((c) => c.name === a)?.value));
          if (at.every((b) => b !== null)) q.span.textContent = `${q.type === "WorldPosition" ? "" : "at "}${at.map((b) => String(Number((b / FixedOne).toFixed(2)))).join(", ")} m`;
        }
      } catch {
        // The type's name stays.
      }
    }, 30);
  }

  /** A FixedPoint at a path, in metres: typing a number writes its Bits. */
  function fixedEditor(path, bits, readOnly) {
    const wrap = el("span", "leaf fixed");
    const input = el("input");
    input.type = "text";
    input.inputMode = "decimal";
    input.className = "num";
    const text = metresText(bits);
    input.value = text;
    input.title = `${path}\nBits ${bits}: a fixed-point number, metres × 131,072`;
    const done = () => {
      const parsed = Number(input.value);
      if (input.value.trim() === "" || Number.isNaN(parsed)) { input.classList.add("bad"); return; }
      input.classList.remove("bad");
      const to = Math.round(parsed * FixedOne);
      if (to === bits) { input.value = text; return; }
      if (to < -2147483648 || to > 2147483647) { input.classList.add("bad"); return; }
      void apply([{ op: "replace", path: `${path}.Bits`, value: to }], `Set ${path}`, path);
    };
    input.addEventListener("change", done);
    input.addEventListener("keydown", (e) => { onEnter(e); if (e.key === "Escape") { input.value = text; } });
    input.disabled = !!readOnly;
    wrap.append(input, el("span", "dim", "m"));
    return wrap;
  }

  /** A WorldPosition's x, y and z in metres, and for a WorldTransform its turn too, each edited at its own path. */
  async function placeStruct(path, type, readOnly) {
    const sub = el("div", "struct");
    const line = (label, editor) => { const srow = el("div", "srow"); srow.append(el("span", "sname", label), editor); sub.appendChild(srow); };
    const posPath = type === "WorldTransform" ? `${path}.Position` : path;
    const p = await fetchNode(posPath);
    for (const a of ["x", "y", "z"]) {
      const c = p.children?.find((x) => x.name === a);
      if (!c) continue;
      const bits = bitsOf(c.value) ?? bitsOf({ Bits: (await fetchNode(`${posPath}.${a}`)).children?.find((x) => x.name === "Bits")?.value });
      if (bits !== null) line(a, fixedEditor(`${posPath}.${a}`, bits, readOnly || !!p.readOnly));
    }
    if (type === "WorldTransform") {
      const q = await fetchNode(`${path}.Orientation`).catch(() => null);
      for (const c of q?.children ?? []) line(`turn ${c.name}`, await leafEditor(`${path}.Orientation.${c.name}`, c.type, c.value, readOnly || !!q.readOnly));
    }
    return sub;
  }

  async function propertyRow(parentPath, c, pdesc, readOnly) {
    const path = join(parentPath, c.name);
    const row = el("div", "prow");
    row.append(el("span", "pname", c.name), el("span", "ptype", c.type));
    const cell = el("span", "pvalue");
    row.appendChild(cell);
    const open = () => { const b = el("button", "link", "open"); b.addEventListener("click", () => { expandTo(path); void select(path); }); return b; };
    switch (c.kind) {
      case "value":
        cell.appendChild(await leafEditor(path, c.type, c.value, readOnly, pdesc));
        break;
      case "null":
        cell.appendChild(el("span", "dim", "null"));
        break;
      case "class": {
        if (c.type === "FixedPoint" && bitsOf(c.value) !== null) {
          cell.appendChild(fixedEditor(path, bitsOf(c.value), readOnly));
        } else if (c.type === "WorldPosition" || c.type === "WorldTransform") {
          // A place: its numbers here, in metres, with open for the tree.
          try { cell.append(await placeStruct(path, c.type, readOnly), open()); } catch { cell.append(el("span", "dim", c.preview), open()); }
        } else if (c.value && typeof c.value === "object") {
          // A small struct: its fields inline, each edited at its own path.
          const n = await fetchNode(path);
          const sub = el("div", "struct");
          for (const x of n.children) {
            const srow = el("div", "srow");
            srow.append(el("span", "sname", x.name));
            srow.appendChild(await leafEditor(join(path, x.name), x.type, x.value, readOnly));
            sub.appendChild(srow);
          }
          cell.appendChild(sub);
        } else {
          cell.append(el("span", "dim", c.preview), open());
        }
        break;
      }
      case "array": {
        cell.append(el("span", "dim", `${(c.count ?? 0).toLocaleString()} items`), open());
        if (!readOnly) cell.appendChild(await addButton(path, c.type));
        break;
      }
      case "handle":
        cell.append(el("span", "dim", c.preview), c.preview === "null" ? el("span") : open());
        break;
      default:
        cell.append(el("span", "dim", c.preview), open());
    }
    return row;
  }

  async function arrayRow(arrayPath, c, n, readOnly) {
    const path = join(arrayPath, c.name);
    const index = Number(c.name);
    const row = el("div", "prow");
    row.append(el("span", "pname", `[${c.name}]`), el("span", "ptype", c.type));
    const cell = el("span", "pvalue");
    row.appendChild(cell);
    if (c.kind === "value") {
      cell.appendChild(await leafEditor(path, c.type, c.value, readOnly));
    } else {
      const b = el("button", "link", "open");
      b.addEventListener("click", () => { expandTo(path); void select(path); });
      cell.append(el("span", "dim", c.preview), b);
    }
    if (!readOnly) {
      const tools = el("span", "tools");
      const up = el("button", "icon", "↑"); up.title = "Move up"; up.disabled = index === 0;
      const down = el("button", "icon", "↓"); down.title = "Move down"; down.disabled = n.total !== null && index >= n.total - 1;
      const del = el("button", "icon", "✕"); del.title = "Remove";
      up.addEventListener("click", () => apply([{ op: "move", from: path, path: join(arrayPath, String(index - 1)) }], `Move ${c.name} up`, arrayPath));
      down.addEventListener("click", () => apply([{ op: "move", from: path, path: join(arrayPath, String(index + 1)) }], `Move ${c.name} down`, arrayPath));
      del.addEventListener("click", () => apply([{ op: "remove", path }], `Remove ${arrayPath}[${c.name}]`, arrayPath));
      tools.append(up, down, del);
      row.appendChild(tools);
    }
    return row;
  }

  function arrayToolbar(path, n, desc, readOnly) {
    const bar = el("div", "toolbar");
    bar.appendChild(el("span", "dim", `${(n.total ?? n.children.length).toLocaleString()} items of ${desc?.elementType ?? n.type}`));
    if (!readOnly) addButton(path, n.type).then((b) => bar.appendChild(b));
    return bar;
  }

  async function addButton(arrayPath, arrayType) {
    const b = el("button", "link", "+ add");
    b.title = "Append a default item";
    b.addEventListener("click", async () => {
      try {
        const desc = await typeOf(arrayType);
        const elementType = desc.elementType;
        if (!elementType) throw new Error(`Cannot tell the element type of ${arrayType}`);
        if (elementType.startsWith("handle:")) {
          const inner = elementType.slice("handle:".length);
          const chosen = window.prompt(`Class for the new ${inner} (a concrete type, for example entMeshComponent):`, inner);
          if (!chosen) return;
          const value = await createInstance(chosen);
          await apply([{ op: "add", path: `${arrayPath}.-`, value: { Data: value } }], `Add ${chosen} to ${arrayPath}`, arrayPath);
          return;
        }
        const value = await createInstance(elementType);
        await apply([{ op: "add", path: `${arrayPath}.-`, value }], `Add ${elementType} to ${arrayPath}`, arrayPath);
      } catch (e) {
        status(e.message, "error");
      }
    });
    return b;
  }

  async function handleCreateRow(path, n) {
    const row = el("div", "prow");
    row.append(el("span", "pname", "Data"), el("span", "ptype", n.type));
    const cell = el("span", "pvalue");
    const b = el("button", "link", "create");
    b.addEventListener("click", async () => {
      const desc = await typeOf(n.type).catch(() => null);
      const chosen = window.prompt("Class for the new object:", desc?.elementType ?? "");
      if (!chosen) return;
      try {
        const value = await createInstance(chosen);
        await apply([{ op: "replace", path: `${path}.Data`, value }], `Create ${chosen}`, path);
      } catch (e) { status(e.message, "error"); }
    });
    cell.append(el("span", "dim", "null"), b);
    row.appendChild(cell);
    return row;
  }

  // ---- leaf editors --------------------------------------------------------------------------
  const IntTypes = new Set(["Int8", "Int16", "Int32", "Int64", "Uint8", "Uint16", "Uint32", "Uint64"]);

  /** An input for a leaf. Values with a $value field (CName, ResourcePath, TweakDBID, ...) edit that field and keep the rest. */
  async function leafEditor(path, type, value, readOnly, pdesc, onCommitted) {
    const wrap = el("span", "leaf");
    const isWrapped = value !== null && typeof value === "object" && "$value" in value;
    const shown = isWrapped ? value.$value : value;
    const desc = pdesc ?? (await typeOf(type).catch(() => null));
    const commit = async (newShown) => {
      const newValue = isWrapped ? { ...value, $value: newShown } : newShown;
      await apply([{ op: "replace", path, value: newValue }], `Set ${path}`, path, onCommitted);
    };
    let input;
    if (desc?.kind === "enum" && desc.enumValues) {
      input = el("select");
      for (const v of desc.enumValues) { const o = el("option", "", v); o.value = v; input.appendChild(o); }
      input.value = String(shown);
      input.addEventListener("change", () => commit(input.value));
    } else if (type === "Bool") {
      input = el("input");
      input.type = "checkbox";
      input.checked = shown === 1 || shown === true;
      input.addEventListener("change", () => commit(input.checked ? 1 : 0));
    } else if (type === "Float" || type === "Double" || IntTypes.has(type)) {
      input = el("input");
      input.type = "text";
      input.inputMode = "decimal";
      input.className = "num";
      input.value = String(shown);
      const done = () => {
        const parsed = Number(input.value);
        if (Number.isNaN(parsed)) { input.classList.add("bad"); return; }
        input.classList.remove("bad");
        const v = type === "Float" ? Math.fround(parsed) : IntTypes.has(type) ? Math.trunc(parsed) : parsed;
        if (v === shown) { input.value = String(shown); return; }
        void commit(v);
      };
      input.addEventListener("change", done);
      input.addEventListener("keydown", (e) => { onEnter(e); if (e.key === "Escape") { input.value = String(shown); } });
    } else {
      input = el("input");
      input.type = "text";
      input.value = shown === null || shown === undefined ? "" : typeof shown === "object" ? JSON.stringify(shown) : String(shown);
      const done = () => {
        let v = input.value;
        if (typeof shown === "object" && shown !== null) { try { v = JSON.parse(v); } catch { input.classList.add("bad"); return; } }
        if (v === shown) return;
        void commit(v);
      };
      input.addEventListener("change", done);
      input.addEventListener("keydown", onEnter);
    }
    input.disabled = !!readOnly;
    wrap.appendChild(input);
    if (isWrapped && value.$storage === "uint64") wrap.appendChild(el("span", "dim", "hash"));
    // A mesh's path: every sector of the game that places it (docs/design/sector-overlaps.md, W3).
    if (isWrapped && typeof shown === "string" && /\.mesh$/i.test(shown)) {
      const every = el("button", "link", "Every copy");
      every.title = "Find Every Copy: the sectors of the game that place this mesh, from the world index";
      every.addEventListener("click", () => request("findCopies", { mesh: shown }).catch((e) => status(e.message, "error")));
      wrap.appendChild(every);
    }
    // A LocKey (a string, or a LocalizationString's value): its text beside it, from the LocKeys index.
    const locKey = typeof shown === "string" ? shown : shown && typeof shown === "object" && typeof shown.value === "string" ? shown.value : "";
    if (/^LocKey#[\w\-.]+$/.test(locKey)) {
      request("locText", { query: locKey }).then((text) => {
        if (!text) return;
        input.title = text;
        wrap.appendChild(el("span", "dim lockey", text.length > 80 ? `${text.slice(0, 77)}…` : text));
      }).catch(() => {});
    }
    return wrap;
  }

  // ---- applying edits ------------------------------------------------------------------------
  /** Enter leaves the box, and its change event commits: one edit a value. Committing here too made two of them, so the
      first Ctrl+Z took back nothing (EDGEweb, 2026-12-28; the sector view's Properties had it before). */
  function onEnter(e) {
    if (e.key !== "Enter") return;
    e.preventDefault();
    e.target.blur();
  }

  async function apply(ops, label, refreshPath, after) {
    try {
      status("…");
      await patch(ops, label);
      status(label);
      nodes.delete(refreshPath);
      if (after) {
        await after();
      } else if (isSpecial()) {
        await rerender();
      } else {
        await renderGrid();
        await refreshTreeFrom(refreshPath || ops[0].path);
      }
    } catch (e) {
      status(e.message, "error");
      await rerender();
    }
  }

  // ---- search ---------------------------------------------------------------------------------
  /**
   * A path typed or pasted into the search box (nodes.179.Data.buffer.Data, or nodes[179].Data): the tree opens
   * there and selects it. False when the text is not a path in the file, so the box searches as before.
   */
  async function goToPath(text) {
    const path = text.replace(/\[(\d+)\]/g, ".$1").replace(/\.{2,}/g, ".").replace(/^\.|\.$/g, "");
    if (!/^[A-Za-z_$][\w$]*(\.[\w$]+)*$/.test(path)) return false;
    const root = nodes.get("") ?? (await fetchNode("").catch(() => null));
    if (!root?.children?.some((c) => c.name === path.split(".")[0])) return false;
    try {
      await fetchNode(path);
    } catch {
      return false;
    }
    if (mode !== "tree") {
      mode = "tree";
      await render(true);
    }
    await revealInTree(path);
    await select(path, true);
    status("");
    return true;
  }

  async function runSearch(query) {
    const grid = $("grid");
    if (!query) { status(""); if (!isSpecial()) await renderGrid(); return; }
    status("searching…");
    try {
      // On a sector's 3D view the hits are selected there, as things (the owner, 2026-11-25: "12 matches" showed
      // nothing, since the list goes to the property pane the 3D view hides).
      if (mode === "sector" && meshView?.selectEntry) {
        const all = await search(query, "", 20000);
        // The file's values, and each thing's class, mesh and resource (a cooked or instanced node's mesh is not in the values).
        const entries = await request("sectorEntriesOf", { paths: all.hits.map((h) => h.path), query });
        if (entries.length) meshView.selectEntry(entries);
        const things = entries.length ? `${entries.length.toLocaleString()} thing${entries.length === 1 ? "" : "s"} selected` : "nothing in the view matches";
        const values = all.total ? `; ${all.total.toLocaleString()} match${all.total === 1 ? "" : "es"} in the file's values${all.truncated ? ` (the first ${all.hits.length.toLocaleString()} read)` : ""}, which the same search in Tree lists` : "";
        status(`${things} (by class, mesh or value)${values}`);
        return;
      }
      // Another 3D view hides the property pane too: the matches show in Tree.
      if (mode === "mesh" || mode === "anims") { mode = "tree"; await render(true); }
      const r = await search(query, "", 500);
      status(`${r.total.toLocaleString()} match${r.total === 1 ? "" : "es"}${r.truncated ? `, first ${r.hits.length} shown` : ""}`);
      const list = el("div", "results");
      $("propsLabel").textContent = `Search: ${query}`;
      if (r.hits.length === 0) list.appendChild(el("div", "dim", "No matches."));
      for (const h of r.hits) {
        const row = el("div", "result" + (isCompiled(h.path) ? " compiled" : ""));
        row.title = h.path;
        row.append(el("span", "rpath", h.path), el("span", "rtype", h.type), el("span", "rpreview", h.preview));
        // A LocKey hit shows its text on hover, keeping the list short; the grid shows it beside the value.
        if (/^LocKey#[\w\-.]+$/.test(h.preview)) {
          request("locText", { query: h.preview }).then((text) => { if (text) row.title = `${h.path}\n${text}`; }).catch(() => {});
        }
        row.addEventListener("click", () => { if (isSpecial()) { mode = "tree"; void render(); } void revealInTree(h.path); void select(h.path, true); });
        list.appendChild(row);
      }
      grid.replaceChildren(list);
    } catch (e) {
      status(e.message, "error");
    }
  }

  // ---- table view (localization files) ---------------------------------------------------------
  let filterQuery = "";
  let filterTimer;
  let tablePage = 0;
  const PageSize = 200;
  let pendingRow = null;

  // Column widths by column name, the same for every localization file. The host keeps them (globalState),
  // since a webview's own state is per panel. A column without one: # and the keys fit their content,
  // femaleVariant shares what is left with maleVariant. maleVariant never gets a width: it takes whatever
  // the others leave, so the ✕ column stays at the right edge.
  let columnWidths = {};
  const FlexColumn = "maleVariant";
  const SharedColumns = new Set(["femaleVariant", FlexColumn]);
  const ToolsColumn = 36;       // the ✕ column
  const SharedMin = 120;        // the least femaleVariant (while sharing) and maleVariant keep
  const ColumnMin = 40;
  const ColumnMax = 1200;
  const KeyColumnMin = 120;     // a key column's first width: its widest key on the page, within these
  const KeyColumnMax = 420;
  const CellPadding = 12;       // td padding, both sides
  const InputPadding = 18;      // an input's padding and border, and a little room
  const measureCtx = document.createElement("canvas").getContext("2d");
  const fontOf = (e) => { const cs = getComputedStyle(e); return `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`; };
  const textWidth = (text, font) => { measureCtx.font = font; return Math.ceil(measureCtx.measureText(text).width); };

  /** The width that shows the column's header and every value on the page in full. */
  function fitWidth(tbl, index) {
    const label = tbl.rows[0]?.cells[index]?.querySelector(".label");
    let widest = label ? label.scrollWidth + CellPadding + 8 : 0;
    let inputFont = null;
    let cellFont = null;
    for (const row of [...tbl.rows].slice(1)) {
      const cell = row.cells[index];
      if (!cell) continue;
      const input = cell.querySelector("input[type=text], select");
      if (!input) {
        cellFont ??= fontOf(cell);
        widest = Math.max(widest, textWidth(cell.textContent ?? "", cellFont) + CellPadding);
        continue;
      }
      inputFont ??= fontOf(input);
      const select = input.tagName === "SELECT";
      const text = select ? input.selectedOptions[0]?.textContent ?? "" : input.value;
      widest = Math.max(widest, textWidth(text, inputFont) + (select ? 28 : InputPadding) + CellPadding);
    }
    return Math.min(Math.max(widest, ColumnMin), ColumnMax);
  }

  /** The table's width: the grid's, less its padding. */
  function roomFor(tbl) {
    const grid = tbl.parentElement;
    if (!grid) return Infinity;
    const cs = getComputedStyle(grid);
    return grid.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  }

  /** The widest column i can be while the columns without a width keep their minimum and ✕ stays on screen. */
  function widestFor(tbl, cols, i) {
    const others = cols.reduce((n, c, k) => k === i ? n : n + (parseFloat(c.style.width) || SharedMin), ToolsColumn);
    return Math.max(ColumnMin, Math.floor(roomFor(tbl) - others));
  }

  /**
   * Sets the table's least width: every set width, and the minimum for the columns sharing the rest. Only
   * widths kept from a wider editor, or an editor narrower than that, make the table scroll sideways; the
   * ✕ column sticks to the right edge then.
   */
  function keepTextRoom(tbl, cols) {
    tbl.style.minWidth = `${cols.reduce((n, c) => n + (parseFloat(c.style.width) || SharedMin), ToolsColumn)}px`;
  }

  function saveColumnWidth(name, width) {
    if (width === undefined) delete columnWidths[name];
    else columnWidths[name] = width;
    vscode.postMessage({ type: "columns", widths: columnWidths });
  }

  /**
   * A column's header, with the handle on its right edge: drag to resize. A double-click fits a key column
   * (or #) to its content, and gives femaleVariant back its share of the rest. maleVariant has no handle.
   */
  function columnHeader(tbl, cols, columns, i) {
    const name = columns[i];
    const th = el("th");
    th.title = name === FlexColumn ? `${name}: takes the width the other columns leave` : name;
    th.appendChild(el("span", "label", name));
    if (name === FlexColumn) return th;
    const grip = el("span", "colgrip");
    grip.title = SharedColumns.has(name) ? "Drag to resize. Double-click to share the width again." : "Drag to resize. Double-click to fit.";
    grip.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      grip.setPointerCapture(e.pointerId);
      grip.classList.add("active");
      document.body.classList.add("col-resizing");
      const startX = e.clientX;
      const startWidth = Math.round(th.getBoundingClientRect().width);
      const widest = Math.min(ColumnMax, Math.max(startWidth, widestFor(tbl, cols, i)));
      let width = startWidth;
      const move = (ev) => {
        width = Math.min(Math.max(ColumnMin, Math.round(startWidth + ev.clientX - startX)), widest);
        cols[i].style.width = `${width}px`;
        keepTextRoom(tbl, cols);
      };
      const up = () => {
        grip.removeEventListener("pointermove", move);
        grip.removeEventListener("pointerup", up);
        grip.removeEventListener("pointercancel", up);
        grip.classList.remove("active");
        document.body.classList.remove("col-resizing");
        if (width !== startWidth) saveColumnWidth(name, width);
      };
      grip.addEventListener("pointermove", move);
      grip.addEventListener("pointerup", up);
      grip.addEventListener("pointercancel", up);
    });
    grip.addEventListener("dblclick", (e) => {
      e.preventDefault();
      if (SharedColumns.has(name)) {
        cols[i].style.removeProperty("width");
        saveColumnWidth(name, undefined);
      } else {
        const width = Math.min(fitWidth(tbl, i), widestFor(tbl, cols, i));
        cols[i].style.width = `${width}px`;
        saveColumnWidth(name, width);
      }
      keepTextRoom(tbl, cols);
    });
    th.appendChild(grip);
    return th;
  }

  /** Goes to the row the host asked for: its page, unfiltered, with the row focused. */
  async function showPendingRow() {
    const index = pendingRow;
    pendingRow = null;
    if (index === null || index === undefined) return;
    filterQuery = "";
    tablePage = Math.floor(index / PageSize);
    await renderTable(index);
  }

  /** Renders the current page. With focusIndex, the page then scrolls to that row and focuses its first field. */
  async function renderTable(focusIndex) {
    const seq = ++renderSeq;
    const grid = $("grid");
    const t = table;
    const parts = [];
    const bar = el("div", "toolbar");
    const filter = el("input");
    filter.id = "filter";
    filter.type = "search";
    filter.placeholder = "Filter rows (key or text)";
    filter.value = filterQuery;
    filter.addEventListener("input", () => { clearTimeout(filterTimer); filterTimer = setTimeout(() => { filterQuery = filter.value.trim(); tablePage = 0; void renderTable(); }, 300); });
    const add = el("button", "link", "+ add row");
    add.addEventListener("click", async () => {
      try {
        const value = await createInstance(t.entryType);
        await apply([{ op: "add", path: `${t.path}.-`, value }], "Add row", t.path, async () => {
          // The new row is the last one. Ask for the count after the add, since a filter leaves the cached node stale.
          const total = (await getNode(t.path, 0, 1)).total ?? 1;
          filterQuery = "";
          tablePage = Math.floor((total - 1) / PageSize);
          await renderTable(total - 1);
        });
      } catch (e) { status(e.message, "error"); }
    });
    bar.append(filter);
    if (!info?.readOnly) bar.appendChild(add);
    parts.push(bar);

    let rows = [];
    let total = 0;
    let indices = null;
    try {
      if (filterQuery) {
        const r = await search(filterQuery, t.path, 2000);
        indices = [...new Set(r.hits.map((h) => h.path.slice(t.path.length + 1).split(".")[0]))];
        total = indices.length;
        const pageIdx = indices.slice(tablePage * PageSize, (tablePage + 1) * PageSize);
        const got = pageIdx.length ? await getNodes(pageIdx.map((i) => `${t.path}.${i}`)) : [];
        rows = got.map((n, k) => ({ index: Number(pageIdx[k]), value: n.value }));
        status(`${total.toLocaleString()} row${total === 1 ? "" : "s"} match${r.truncated ? " (first 2000 matches searched)" : ""}`);
      } else {
        const n = await getNode(t.path, tablePage * PageSize, PageSize);
        nodes.set(t.path, n);
        total = n.total ?? 0;
        rows = n.children.map((c) => ({ index: Number(c.name), value: c.value }));
      }
    } catch (e) {
      if (seq === renderSeq) grid.replaceChildren(el("div", "error", e.message));
      return;
    }
    if (seq !== renderSeq) return;

    const tbl = el("table", "rows");
    const columns = ["#", ...t.keys, "femaleVariant", "maleVariant"];
    const colgroup = el("colgroup");
    const cols = columns.map((name) => {
      const c = el("col");
      if (typeof columnWidths[name] === "number" && name !== FlexColumn) c.style.width = `${columnWidths[name]}px`;
      colgroup.appendChild(c);
      return c;
    });
    const toolsCol = el("col");
    toolsCol.style.width = `${ToolsColumn}px`;
    colgroup.appendChild(toolsCol);
    tbl.appendChild(colgroup);
    const head = el("tr");
    columns.forEach((name, i) => head.appendChild(columnHeader(tbl, cols, columns, i)));
    head.appendChild(el("th", "tools"));
    tbl.appendChild(head);
    const entryDesc = await typeOf(t.entryType).catch(() => null);
    let focusRow = null;
    for (const r of rows) {
      const tr = el("tr");
      if (r.index === focusIndex) { tr.classList.add("focus"); focusRow = tr; }
      tr.appendChild(el("td", "idx", String(r.index)));
      const rowPath = `${t.path}.${r.index}`;
      for (const f of [...t.keys, "femaleVariant", "maleVariant"]) {
        const td = el("td", f === "femaleVariant" || f === "maleVariant" ? "text" : "key");
        const pdesc = entryDesc?.properties?.find((p) => p.name === f);
        td.appendChild(await leafEditor(`${rowPath}.${f}`, pdesc?.type ?? "String", r.value?.[f] ?? "", !!info?.readOnly, pdesc, async () => { nodes.delete(t.path); }));
        tr.appendChild(td);
      }
      const tools = el("td", "tools");
      const del = el("button", "icon", "✕");
      del.title = "Delete row";
      del.addEventListener("click", () => apply([{ op: "remove", path: rowPath }], `Delete row ${r.index}`, t.path));
      if (!info?.readOnly) tools.appendChild(del);
      tr.appendChild(tools);
      tbl.appendChild(tr);
    }
    parts.push(tbl);

    const pager = el("div", "pager");
    const pages = Math.max(1, Math.ceil(total / PageSize));
    const prev = el("button", "", "‹ prev"); prev.disabled = tablePage === 0;
    const next = el("button", "", "next ›"); next.disabled = tablePage >= pages - 1;
    prev.addEventListener("click", () => { tablePage--; void renderTable(); });
    next.addEventListener("click", () => { tablePage++; void renderTable(); });
    pager.append(prev, el("span", "dim", `rows ${(tablePage * PageSize + 1).toLocaleString()} to ${Math.min(total, (tablePage + 1) * PageSize).toLocaleString()} of ${total.toLocaleString()}`), next);
    parts.push(pager);

    if (seq !== renderSeq) return;
    $("propsLabel").textContent = `${t.type}  ·  ${t.entryType}`;
    grid.replaceChildren(...parts);
    // Columns with no width kept: # and the keys fit their content on this page; the texts share the rest.
    columns.forEach((name, i) => {
      if (typeof columnWidths[name] === "number" || SharedColumns.has(name)) return;
      const fit = fitWidth(tbl, i);
      const first = name === "#" ? fit : Math.min(Math.max(fit, KeyColumnMin), KeyColumnMax);
      // Narrower when the editor is, but a key column keeps its 120 pixels.
      cols[i].style.width = `${Math.max(Math.min(first, widestFor(tbl, cols, i)), name === "#" ? ColumnMin : KeyColumnMin)}px`;
    });
    keepTextRoom(tbl, cols);
    if (focusRow) {
      focusRow.scrollIntoView({ block: "center" });
      focusRow.querySelector("input, select")?.focus();
    } else if (filterQuery && document.activeElement !== filter) {
      filter.focus(); filter.setSelectionRange(filter.value.length, filter.value.length);
    }
  }

  // ---- the splitter between the tree and the properties -----------------------------------------
  // Drag sets --tree on #body in pixels; the width is kept in the webview state so a reload keeps it.
  const splitter = $("splitter");
  const body = $("body");
  const savedTree = vscode.getState()?.treeWidth;
  if (typeof savedTree === "number") body.style.setProperty("--tree", `${savedTree}px`);
  splitter.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    splitter.setPointerCapture(e.pointerId);
    splitter.classList.add("active");
    document.body.classList.add("resizing");
    const left = body.getBoundingClientRect().left;
    let width = $("tree").getBoundingClientRect().width;
    const move = (ev) => {
      width = Math.min(Math.max(160, ev.clientX - left), body.clientWidth * 0.7);
      body.style.setProperty("--tree", `${Math.round(width)}px`);
    };
    const up = () => {
      splitter.removeEventListener("pointermove", move);
      splitter.removeEventListener("pointerup", up);
      splitter.removeEventListener("pointercancel", up);
      splitter.classList.remove("active");
      document.body.classList.remove("resizing");
      vscode.setState({ ...(vscode.getState() ?? {}), treeWidth: Math.round(width) });
    };
    splitter.addEventListener("pointermove", move);
    splitter.addEventListener("pointerup", up);
    splitter.addEventListener("pointercancel", up);
  });
  splitter.addEventListener("dblclick", () => {
    body.style.removeProperty("--tree");
    const s = vscode.getState() ?? {}; delete s.treeWidth; vscode.setState(s);
  });

  // ---- atlas view (inkTextureAtlas) --------------------------------------------------------------
  // Game atlases keep clippingRectInPixels at zero; only clippingRectInUVCoords counts in the game. So
  // the rectangles are drawn from UV times the texture size, and an edit here writes both rectangles.
  const SVG = "http://www.w3.org/2000/svg";
  const RectKeys = ["left", "top", "right", "bottom"];
  const UvKeys = ["Left", "Top", "Right", "Bottom"];
  const images = new Map();     // depot path -> { src, png, w, h, error }, converted once per document
  let partsFilter = "";
  let atlasFit = true;
  let atlasPixel = false;
  let atlasLabels = null;       // null: on while the slot has few parts

  /** An inkTextureAtlas gets the atlas view, starting on the first slot that has parts. */
  async function detectAtlas() {
    if (info.type !== "inkTextureAtlas") return null;
    const slots = await readSlots();
    if (slots.length === 0) return null;
    const first = slots.findIndex((s) => s.count > 0);
    return { slots, slot: first < 0 ? 0 : first, parts: [] };
  }

  /** The slots with their texture and part count, plus the root's own texture and parts when an older file uses them. */
  async function readSlots() {
    const out = [];
    const list = await getNode("slots", 0, 10).catch(() => null);
    for (const c of list?.children ?? []) {
      const p = join("slots", c.name);
      out.push(slotInfo(p, await getNode(p), `slot ${c.name}`));
    }
    const root = await getNode("");
    const rootParts = root.children?.find((c) => c.name === "parts");
    if (rootParts && (rootParts.count ?? 0) > 0) out.push(slotInfo("", root, "root"));
    return out;
  }

  function slotInfo(path, node, name) {
    const depot = node.children?.find((c) => c.name === "texture")?.value?.DepotPath?.$value;
    return {
      path, name,
      texture: depot && depot !== "0" ? depot : "",
      count: node.children?.find((c) => c.name === "parts")?.count ?? 0,
      partsPath: join(path, "parts"),
    };
  }

  /** Every part of the slot with its values, fetched 200 at a time. */
  async function loadParts(slot) {
    const first = await getNode(slot.partsPath, 0, 1);
    const total = first.total ?? 0;
    slot.count = total;
    const paths = Array.from({ length: total }, (_, i) => `${slot.partsPath}.${i}`);
    const parts = [];
    for (let i = 0; i < paths.length; i += 200) {
      const got = await getNodes(paths.slice(i, i + 200));
      got.forEach((n, k) => parts.push(partOf(paths[i + k], i + k, n)));
    }
    return parts;
  }

  function partOf(path, index, n) {
    const get = (name) => n.children?.find((c) => c.name === name)?.value;
    const raw = { partName: get("partName"), px: get("clippingRectInPixels") ?? {}, uv: get("clippingRectInUVCoords") ?? {} };
    return { path, index, name: raw.partName?.$value ?? "", raw };
  }

  /** The rectangle in texture pixels: from UV when the texture size is known and UV is set, else as stored in pixels. */
  function pixelRect(part, size) {
    const { px, uv } = part.raw;
    if (size && UvKeys.some((k) => (uv[k] ?? 0) !== 0)) {
      return { left: Math.round((uv.Left ?? 0) * size.w), top: Math.round((uv.Top ?? 0) * size.h), right: Math.round((uv.Right ?? 0) * size.w), bottom: Math.round((uv.Bottom ?? 0) * size.h) };
    }
    return { left: px.left ?? 0, top: px.top ?? 0, right: px.right ?? 0, bottom: px.bottom ?? 0 };
  }

  const uvOf = (rect, size) => size ? { Left: Math.fround(rect.left / size.w), Top: Math.fround(rect.top / size.h), Right: Math.fround(rect.right / size.w), Bottom: Math.fround(rect.bottom / size.h) } : null;
  const sizeOf = (slot) => { const i = images.get(slot.texture); return i && i.w ? { w: i.w, h: i.h } : null; };
  const showLabels = () => atlasLabels ?? atlas.parts.length <= 60;

  /** Asks the extension for the texture's PNG once; later renders reuse the answer. */
  async function imageFor(depot) {
    if (!depot) return null;
    if (images.has(depot)) return images.get(depot);
    const entry = { src: "", png: "", w: 0, h: 0, error: "" };
    images.set(depot, entry);
    try {
      const r = await request("texture", { depot });
      entry.src = r.src;
      entry.png = r.png;
    } catch (e) {
      entry.error = e.message;
    }
    return entry;
  }

  async function renderAtlas() {
    const seq = ++renderSeq;
    const a = atlas;
    const grid = $("grid");
    const slot = a.slots[a.slot];
    let image;
    try {
      [a.parts, image] = await Promise.all([loadParts(slot), imageFor(slot.texture)]);
    } catch (e) {
      if (seq === renderSeq) grid.replaceChildren(el("div", "error", e.message));
      return;
    }
    if (seq !== renderSeq) return;
    if (!a.parts.some((p) => p.path === selected)) selected = a.parts[0]?.path ?? "";
    shownPath = selected || "(root)";
    renderPartsList();

    // The stage: the texture with the overlay, or a note when there is nothing to draw.
    const stage = el("div", "stage" + (atlasFit ? " fit" : "") + (atlasPixel ? " pixel" : ""));
    const svg = document.createElementNS(SVG, "svg");
    const dims = el("span", "dim");
    if (!slot.texture) {
      stage.appendChild(el("div", "note", "This slot has no texture. Its parts are listed on the left and edited below; the tree has everything else."));
    } else if (image.error) {
      stage.appendChild(el("div", "note", `Could not show ${slot.texture}: ${image.error}`));
    } else {
      const img = el("img");
      img.alt = slot.texture;
      let retried = false;
      img.addEventListener("load", () => {
        image.w = img.naturalWidth;
        image.h = img.naturalHeight;
        dims.textContent = `${image.w} × ${image.h}`;
        drawOverlay(svg, img, image);
        if (seq === renderSeq) { fillPartsList(); void renderPartForm(); }
      });
      img.addEventListener("error", async () => {
        if (!retried && image.png) {
          // The resource URI was refused: ask for the bytes and keep the data URI for later renders.
          retried = true;
          try { image.src = await request("textureData", { png: image.png }); img.src = image.src; return; } catch (e) { image.error = e.message; }
        } else {
          image.error = `the page could not load ${image.png}`;
        }
        stage.replaceChildren(el("div", "note", `Could not show ${slot.texture}: ${image.error}`));
      });
      img.src = image.src;
      stage.append(img, svg);
    }

    const bar = el("div", "toolbar");
    const pick = el("select");
    a.slots.forEach((s, i) => {
      const o = el("option", "", `${s.name}: ${s.texture ? s.texture.split("\\").pop() : "no texture"}, ${s.count} part${s.count === 1 ? "" : "s"}`);
      o.value = String(i);
      pick.appendChild(o);
    });
    pick.value = String(a.slot);
    pick.title = slot.texture || "This slot has no texture";
    pick.addEventListener("change", () => { a.slot = Number(pick.value); selected = ""; partsFilter = ""; void renderAtlas(); });
    const fit = el("button", atlasFit ? "on" : "", "Fit");
    const one = el("button", atlasFit ? "" : "on", "1:1");
    const pixel = el("button", atlasPixel ? "on" : "", "Pixels");
    const labels = el("button", showLabels() ? "on" : "", "Labels");
    fit.title = "Scale the texture to the pane"; one.title = "One texture pixel per screen pixel"; pixel.title = "Nearest-neighbour scaling"; labels.title = "Part names on the texture";
    fit.addEventListener("click", () => { atlasFit = true; stage.classList.add("fit"); fit.classList.add("on"); one.classList.remove("on"); });
    one.addEventListener("click", () => { atlasFit = false; stage.classList.remove("fit"); one.classList.add("on"); fit.classList.remove("on"); });
    pixel.addEventListener("click", () => { atlasPixel = !atlasPixel; stage.classList.toggle("pixel", atlasPixel); pixel.classList.toggle("on", atlasPixel); });
    labels.addEventListener("click", () => { atlasLabels = !showLabels(); svg.classList.toggle("labels", atlasLabels); labels.classList.toggle("on", atlasLabels); });
    bar.append(pick, fit, one, pixel, labels, dims);

    const form = el("div");
    form.id = "partForm";
    if (seq !== renderSeq) return;
    $("propsLabel").textContent = `inkTextureAtlas  ·  ${slot.name}`;
    grid.replaceChildren(bar, stage, form);
    await renderPartForm();
  }

  /** The part rectangles over the image, in texture pixels through the viewBox; labels keep a screen size. */
  function drawOverlay(svg, img, image) {
    svg.setAttribute("viewBox", `0 0 ${image.w} ${image.h}`);
    svg.setAttribute("preserveAspectRatio", "none");
    svg.classList.toggle("labels", showLabels());
    svg.replaceChildren();
    const size = { w: image.w, h: image.h };
    for (const p of atlas.parts) {
      const r = pixelRect(p, size);
      const g = document.createElementNS(SVG, "g");
      g.dataset.path = p.path;
      if (p.path === selected) g.classList.add("selected");
      const rect = document.createElementNS(SVG, "rect");
      rect.setAttribute("x", r.left); rect.setAttribute("y", r.top);
      rect.setAttribute("width", Math.max(0, r.right - r.left)); rect.setAttribute("height", Math.max(0, r.bottom - r.top));
      const title = document.createElementNS(SVG, "title");
      title.textContent = `${p.name}\n${r.left}, ${r.top} to ${r.right}, ${r.bottom}  (${r.right - r.left} × ${r.bottom - r.top})`;
      const text = document.createElementNS(SVG, "text");
      text.dataset.x = r.left; text.dataset.y = r.top;
      text.textContent = p.name;
      g.append(title, rect, text);
      g.addEventListener("click", () => void selectPart(p.path));
      svg.appendChild(g);
    }
    const fitText = () => {
      const scale = img.clientWidth / image.w || 1;
      for (const t of svg.querySelectorAll("text")) {
        t.setAttribute("font-size", (11 / scale).toFixed(3));
        t.setAttribute("x", (Number(t.dataset.x) + 3 / scale).toFixed(2));
        t.setAttribute("y", (Number(t.dataset.y) + 13 / scale).toFixed(2));
      }
    };
    fitText();
    new ResizeObserver(fitText).observe(img);
  }

  function renderPartsList() {
    const bar = $("partsBar");
    bar.replaceChildren();
    const filter = el("input");
    filter.id = "partsFilter";
    filter.type = "search";
    filter.placeholder = "Filter parts";
    filter.value = partsFilter;
    filter.addEventListener("input", () => { partsFilter = filter.value.trim().toLowerCase(); fillPartsList(); });
    const add = el("button", "link", "+ add part");
    add.title = "Add a part to this slot";
    add.addEventListener("click", addPart);
    bar.append(filter);
    if (!info?.readOnly) bar.appendChild(add);
    fillPartsList();
  }

  function fillPartsList() {
    const a = atlas;
    const size = sizeOf(a.slots[a.slot]);
    const list = $("partsList");
    list.replaceChildren();
    let shown = 0;
    for (const p of a.parts) {
      if (partsFilter && !p.name.toLowerCase().includes(partsFilter)) continue;
      shown++;
      const r = pixelRect(p, size);
      const row = el("div", "part" + (p.path === selected ? " selected" : ""));
      row.dataset.path = p.path;
      row.title = `${p.path}\n${r.left}, ${r.top} to ${r.right}, ${r.bottom}`;
      row.append(el("span", "name", p.name || "(unnamed)"), el("span", "size", `${r.right - r.left}×${r.bottom - r.top}`));
      row.addEventListener("click", () => void selectPart(p.path));
      list.appendChild(row);
    }
    if (shown === 0) list.appendChild(el("div", "part dim", a.parts.length ? "No part matches." : "No parts in this slot."));
  }

  /** Selects a part in the list and on the image, and shows its form, without touching the rest of the page. */
  async function selectPart(path) {
    selected = path;
    shownPath = path;
    vscode.postMessage({ type: "selected", path });
    for (const x of document.querySelectorAll("#partsList .part.selected, .stage svg g.selected")) x.classList.remove("selected");
    const row = document.querySelector(`#partsList .part[data-path="${CSS.escape(path)}"]`);
    row?.classList.add("selected");
    row?.scrollIntoView({ block: "nearest" });
    document.querySelector(`.stage svg g[data-path="${CSS.escape(path)}"]`)?.classList.add("selected");
    await renderPartForm();
  }

  /** The selected part's form: name, the rectangle in pixels with the UV it maps to, delete, open in tree. */
  async function renderPartForm() {
    const form = $("partForm");
    if (!form) return;
    const a = atlas;
    const slot = a.slots[a.slot];
    const part = a.parts.find((p) => p.path === selected);
    if (!part) {
      form.replaceChildren(el("div", "dim", a.parts.length ? "Click a rectangle, or a part on the left, to edit it." : "No parts in this slot. Use + add part on the left."));
      return;
    }
    const size = sizeOf(slot);
    const image = images.get(slot.texture);
    if (slot.texture && image && !image.error && !size) {
      form.replaceChildren(el("div", "dim", "Loading the texture…"));
      return;
    }
    const rows = [];
    const head = el("div", "toolbar");
    const openTree = el("button", "link", "open in tree");
    openTree.addEventListener("click", () => { mode = "tree"; expandTo(part.path); void render(true); });
    const del = el("button", "link", "delete part");
    del.addEventListener("click", () => apply([{ op: "remove", path: part.path }], `Delete part ${part.name}`, slot.partsPath, async () => { selected = ""; await renderAtlas(); }));
    head.append(el("span", "dim", part.path), openTree);
    if (!info?.readOnly) head.appendChild(del);
    rows.push(head);

    const nameRow = el("div", "prow");
    nameRow.append(el("span", "pname", "partName"), el("span", "ptype", "CName"));
    const nameCell = el("span", "pvalue");
    const nameValue = part.raw.partName ?? { $type: "CName", $storage: "string", $value: part.name };
    nameCell.appendChild(await leafEditor(`${part.path}.partName`, "CName", nameValue, !!info?.readOnly, null, async () => { await renderAtlas(); }));
    nameRow.appendChild(nameCell);
    rows.push(nameRow);

    const r = pixelRect(part, size);
    const f = el("div", "rectform");
    f.append(el("span", "h", ""), ...RectKeys.map((k) => el("span", "h", k)));
    f.append(el("span", "k", "pixels"));
    const inputs = {};
    for (const k of RectKeys) {
      const i = el("input");
      i.type = "text";
      i.inputMode = "numeric";
      i.value = String(r[k]);
      i.disabled = !!info?.readOnly;
      inputs[k] = i;
      f.appendChild(i);
    }
    f.append(el("span", "k", "uv"));
    const uvCells = UvKeys.map(() => el("span", "uv"));
    f.append(...uvCells);
    const showUv = (rect) => { const uv = uvOf(rect, size) ?? part.raw.uv; UvKeys.forEach((k, i) => { uvCells[i].textContent = Number(uv[k] ?? 0).toFixed(6); }); };
    const read = () => { const t = {}; for (const k of RectKeys) t[k] = Number(inputs[k].value); return t; };
    showUv(r);
    const commit = async () => {
      const next = read();
      let bad = false;
      for (const k of RectKeys) { const ok = Number.isInteger(next[k]); inputs[k].classList.toggle("bad", !ok); bad = bad || !ok; }
      if (bad || RectKeys.every((k) => next[k] === r[k])) return;
      const ops = [{ op: "replace", path: `${part.path}.clippingRectInPixels`, value: { $type: "Rect", ...next } }];
      const uv = uvOf(next, size);
      if (uv) ops.push({ op: "replace", path: `${part.path}.clippingRectInUVCoords`, value: { $type: "RectF", ...uv } });
      await apply(ops, `Set ${part.name} rectangle`, slot.partsPath, async () => { await renderAtlas(); });
    };
    for (const i of Object.values(inputs)) {
      i.addEventListener("change", commit);
      i.addEventListener("input", () => showUv(read()));
      i.addEventListener("keydown", onEnter);
    }
    rows.push(f);
    rows.push(el("div", "dim", `${r.right - r.left} × ${r.bottom - r.top} px` + (size ? "" : ". The texture size is not known, so only the pixel rectangle is written; the game reads the UV one.")));
    form.replaceChildren(...rows);
  }

  /** Appends a 64 by 64 part at the origin to the slot and selects it. */
  async function addPart() {
    const a = atlas;
    const slot = a.slots[a.slot];
    try {
      const value = await createInstance("inkTextureAtlasMapper");
      const rect = { left: 0, top: 0, right: 64, bottom: 64 };
      value.partName = { $type: "CName", $storage: "string", $value: "new_part" };
      value.clippingRectInPixels = { $type: "Rect", ...rect };
      const uv = uvOf(rect, sizeOf(slot));
      if (uv) value.clippingRectInUVCoords = { $type: "RectF", ...uv };
      const next = `${slot.partsPath}.${a.parts.length}`;
      await apply([{ op: "add", path: `${slot.partsPath}.-`, value }], "Add part", slot.partsPath, async () => {
        selected = next;
        partsFilter = "";
        await renderAtlas();
        document.querySelector("#partForm .leaf input")?.select();
      });
    } catch (e) {
      status(e.message, "error");
    }
  }

  // ---- wiring ----------------------------------------------------------------------------------
  $("json").addEventListener("click", () => vscode.postMessage({ type: "openAsJson" }));
  $("addToProject").addEventListener("click", () => {
    request("addToProject").catch((e) => status(e.message, "error"));
  });
  $("view").addEventListener("click", () => {
    mode = isSpecial() ? "tree" : home ?? "tree";
    if (mode === "tree" && selected) expandTo(selected);
    void render(true);
  });
  // The tree goes to its own tab, and this one goes back to the file's own view; the two follow each other's selection.
  $("toTab").addEventListener("click", () => {
    vscode.postMessage({ type: "toTab" });
    if (home) { mode = home; void render(true); }
  });
  const searchBox = $("search");
  searchBox.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      const q = searchBox.value.trim();
      void goToPath(q).then((went) => (went ? undefined : runSearch(q)));
    }
    if (e.key === "Escape") { searchBox.value = ""; status(""); void rerender(); }
  });
  // The box's own clear (its ×) or deleting the words: the count goes, and the property pane comes back.
  searchBox.addEventListener("input", () => {
    if (searchBox.value.trim() !== "") return;
    status("");
    if (!isSpecial()) void renderGrid();
  });
  vscode.postMessage({ type: "ready", sidebar: sidebar || treeOnly });
})();
