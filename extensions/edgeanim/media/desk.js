// EDGEanim's Desk page. It draws what the extension says (src/desk.ts) and sends back what is pressed; what is typed
// is kept by the page, so a change of project or a reload loses nothing.
"use strict";
(() => {
  const vscode = acquireVsCodeApi();
  const desk = document.getElementById("desk");
  const form = { prompt: "", rig: "man_base", length: 5, model: "", inPlace: true, upperBodyOnly: false, name: "", more: false, ...(vscode.getState() ?? {}) };
  const keep = (patch) => vscode.setState(Object.assign(form, patch));
  let state = { starting: true };
  let since = 0;
  let timer = 0;

  const el = (tag, props = {}, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === "on") for (const [type, fn] of Object.entries(v)) e.addEventListener(type, fn);
      else if (v !== undefined) e[k] = v;
    }
    e.append(...kids.filter((x) => x !== null && x !== undefined && x !== false));
    return e;
  };
  const send = (type, more = {}) => vscode.postMessage({ type, ...more });
  const button = (label, type, title, cls = "") => el("button", { className: cls, title, on: { click: () => send(type) } }, label);
  const field = (label, control) => el("label", {}, el("span", {}, label), control);
  const pick = (value, options, set, title) => {
    const s = el("select", { title, on: { change: () => set(s.value) } }, ...options.map(([v, text]) => el("option", { value: v }, text)));
    s.value = String(value);
    return s;
  };

  const notice = (text, ...buttons) => el("div", { className: "notice" }, ...[].concat(text).map((t) => el("p", {}, t)), ...buttons);

  /** New animation: the form, and in place of Make whatever is missing. */
  const starting = () => {
    const out = [el("h2", {}, "New animation")];
    if (state.why) {
      out.push(notice(state.why, button("Show REDcode", "redcode", "Opens REDcode's page in Extensions, to install or update it", "main")));
      return out;
    }
    const models = state.models ?? [];
    const model = models.find((m) => m.id === form.model) ?? models[0];
    const length = Math.min(Math.max(Number(form.length) || 5, model?.min ?? 4), model?.max ?? 10);
    const price = model?.costs[length];
    const off = !!state.making;

    const words = el("textarea", { id: "prompt", rows: 3, value: form.prompt, disabled: off, spellcheck: true, placeholder: "leans on a counter and waves someone over", on: { input: () => (keep({ prompt: words.value }), ready()) } });
    out.push(field("Describe it", words));
    out.push(
      el("div", { className: "pair" },
        field("For", pick(form.rig, (state.rigs ?? []).map((r) => [r.id, r.label]), (v) => keep({ rig: v }), "Who the animation is for: people in the street, or V")),
        field("Length", pick(length, Array.from({ length: (model?.max ?? 10) - (model?.min ?? 4) + 1 }, (_, i) => { const s = (model?.min ?? 4) + i; return [s, `${s} seconds`]; }), (v) => (keep({ length: Number(v) }), draw()), "How long it is")),
      ),
    );
    const check = (label, key, title) => {
      const i = el("input", { type: "checkbox", checked: !!form[key], on: { change: () => keep({ [key]: i.checked }) } });
      return el("label", { className: "check", title }, i, el("span", {}, label));
    };
    const name = el("input", { type: "text", value: form.name, placeholder: "from the description", spellcheck: false, on: { input: () => keep({ name: name.value }) } });
    const more = el("details", { open: form.more, on: { toggle: () => keep({ more: more.open }) } },
      el("summary", {}, "More"),
      check("Stays in place", "inPlace", "No travel across the floor. Most animations in the game stay in place"),
      check("Upper body only", "upperBodyOnly", "The legs held still, for a wave, a phone or a gesture"),
      models.length > 1 && field("Model", pick(model?.id, models.map((m) => [m.id, m.label]), (v) => (keep({ model: v }), draw()), "The service's models: the lighter ones are cheaper or quicker")),
      field("Name", name),
    );
    out.push(more);

    if (state.starting) out.push(el("p", { className: "dim" }, el("span", { className: "spin" }), "REDcode is starting…"));
    else if (!state.project) out.push(notice("Animations are kept in a project, and none is open.", button("New Project", "newProject", "REDcode asks for a name and a folder", "main"), button("Open Folder", "openFolder", "A folder with a .cpmodproj project in it")));
    else if (state.key === "none") out.push(notice(["Making an animation from words uses Uthana, a paid service. You need a key of your own from uthana.com.", "The ways to start below are free."], button("Add Key", "addKey", "Saved once, for every EDGE tool on this PC", "main")));
    else if (state.key === "denied") out.push(notice("You told REDcode that EDGEanim may not use the Uthana key. You can change that in REDcode's Keys view.", button("Show Keys", "keys", "Right-click Uthana there, and choose Forget Tool Permissions for This Key")));
    else {
      const go = el("button", { id: "make", className: "main", title: "Makes it in the open project and opens it in the animation editor. The service charges only for a finished animation", on: { click: () => send("make", { prompt: form.prompt, rig: form.rig, length, model: model?.id, inPlace: form.inPlace, upperBodyOnly: form.upperBodyOnly, name: form.name }) } });
      if (state.making) go.append(el("span", { className: "spin" }), el("span", { id: "time" }, "Making…"));
      else go.append(price !== undefined ? `Make, about $${price.toFixed(2)}` : "Make");
      out.push(go);
    }
    out.push(
      el("h2", {}, "Or start free"),
      el("div", { className: "pair" },
        Object.assign(button("From a GLB File", "fromGlb", state.project ? "A clip from Blender or another tool, on the game's skeleton, into this project" : "Open a project first: the clip goes into it"), { disabled: !state.project }),
        button("Watch the Game's", "watchGame", "One of the game's own animations, on a body in 3D. Needs no project"),
      ),
    );
    return out;
  };

  const onDesk = () => {
    const c = state.clip;
    if (!c) return [];
    return [
      el("h2", {}, "On the Desk"),
      el("div", { className: "clip" },
        el("div", { className: "name" }, c.name),
        el("div", { className: "dim" }, `${c.who}, ${c.seconds.toFixed(1)} s${c.from ? `, ${c.from}` : ""}`),
        c.prompt && el("div", { className: "words dim" }, `“${c.prompt}”`),
        c.pairedWith && el("div", { className: "dim" }, `Moves together with ${c.pairedWith}`),
        c.exits?.length > 0 && el("div", { className: "dim" }, `Exit clip: ${c.exits.join(", ")}`),
        c.unapplied && el("div", { className: "warn" }, "Has changes not applied yet"),
        el("div", { className: "pair" }, button("Edit", "edit", "Opens it in the animation editor", "main"), button("Pack and Play", "packAndPlay", "Packs the project and puts it in the game: at once when REDnode runs, else for the next start")),
        el("div", { className: "pair" }, button("Add to Library", "addToLibrary", "Keeps it in the EDGE Library, for your other projects"), button("Guide", "wiki", "Animations in the EDGE wiki")),
      ),
    ];
  };

  /** Make is pressed only with words to send. */
  const ready = () => {
    const b = document.getElementById("make");
    if (b) b.disabled = !!state.making || !form.prompt.trim();
  };
  const draw = () => {
    const at = document.activeElement?.id === "prompt" ? document.activeElement.selectionStart : null;
    desk.replaceChildren(...starting(), ...onDesk());
    ready();
    if (at !== null) {
      const p = document.getElementById("prompt");
      p?.focus();
      p?.setSelectionRange(at, at);
    }
  };

  window.addEventListener("message", ({ data: m }) => {
    if (m.type === "state") {
      if (m.making && !state.making) since = Date.now();
      state = m;
      clearInterval(timer);
      if (m.making) timer = setInterval(() => { const t = document.getElementById("time"); if (t) t.textContent = `Making… ${Math.round((Date.now() - since) / 1000)} s`; }, 1000);
      draw();
    } else if (m.type === "focus") document.getElementById("prompt")?.focus();
    // A name is for one clip: the next one takes its own.
    else if (m.type === "made") keep({ name: "" }), draw();
  });
  draw();
  send("ready");
})();
