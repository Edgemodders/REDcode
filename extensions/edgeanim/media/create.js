// EDGEanim's Create page. It draws what the extension says (src/create.ts) and sends back what is pressed; what is typed
// is kept by the page, so a reload loses nothing.
"use strict";
(() => {
  const vscode = acquireVsCodeApi();
  const page = document.getElementById("create");
  const form = { prompt: "", rig: "man_base", seconds: 5, model: "", inPlace: true, upperBodyOnly: false, name: "", more: false, ...(vscode.getState() ?? {}) };
  const keep = (patch) => vscode.setState(Object.assign(form, patch));
  let state = { starting: true };
  let since = 0;
  let timer = 0;
  let stage = "";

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
  const field = (label, control, title) => el("label", { title }, el("span", {}, label), control);
  const pick = (value, options, set) => {
    const s = el("select", { on: { change: () => set(s.value) } }, ...options.map(([v, text]) => el("option", { value: v }, text)));
    s.value = String(value);
    return s;
  };
  const notice = (text, label, type, title) => el("div", { className: "notice" }, el("p", {}, text), el("button", { className: "main", title, on: { click: () => send(type) } }, label));
  const ask = (type, more = {}) => send(type, { rig: form.rig, seconds: Number(form.seconds) || 5, name: form.name, ...more });

  const draw = () => {
    const at = document.activeElement?.id === "prompt" ? document.activeElement.selectionStart : null;
    if (state.why) return page.replaceChildren(notice(state.why, "Show REDcode", "redcode", "Opens REDcode's page in Extensions, to install or update it"));
    if (state.starting) return page.replaceChildren(el("p", { className: "dim" }, el("span", { className: "spin" }), "REDcode is starting…"));
    const models = state.models ?? [];
    const model = models.find((m) => m.id === form.model) ?? models[0];
    const seconds = () => Number(form.seconds) || 5;
    // What the service makes: whole seconds within its model's range.
    const asked = () => Math.min(Math.max(Math.round(seconds()), model.min), model.max);
    const busy = !!state.making;
    /** What Make says for the seconds asked, when it is there. */
    let price = () => undefined;

    const length = el("input", {
      type: "number",
      min: 0.5,
      max: 60,
      step: 0.5,
      value: String(form.seconds),
      on: {
        change: () => {
          keep({ seconds: Math.min(60, Math.max(0.5, Number(length.value) || 5)) });
          length.value = String(form.seconds);
          // Not draw(): a click on New or Make is what ends the typing, and a button drawn again under it loses the click.
          price();
        },
      },
    });
    const name = el("input", { type: "text", value: form.name, placeholder: "picked for you", spellcheck: false, on: { input: () => keep({ name: name.value }) } });
    const fresh = state.making === "scratch" ? [el("span", { className: "spin" }), el("span", { id: "time" }, "Opening…")] : ["New"];
    const out = [
      el(
        "div",
        { className: "two" },
        field("For", pick(form.rig, (state.rigs ?? []).map((r) => [r.id, r.label]), (v) => keep({ rig: v })), "Whose body it is for: people in the street, or V"),
        field("Seconds", length, "How long it is. You can change it later"),
      ),
      field("Name", name, "Lowercase letters, digits and _"),
      el("button", { id: "new", className: "main", disabled: busy, title: "A figure standing still opens in the animation editor, for you to pose and animate. Free", on: { click: () => ask("new") } }, ...fresh),
      el("div", { className: "or" }, "or from words"),
    ];

    const words = el("textarea", { id: "prompt", rows: 3, value: form.prompt, disabled: busy, spellcheck: true, placeholder: "leans on a counter and waves someone over", on: { input: () => (keep({ prompt: words.value }), ready()) } });
    out.push(field("Describe it", words));
    const check = (label, key, title) => {
      const i = el("input", { type: "checkbox", checked: !!form[key], on: { change: () => keep({ [key]: i.checked }) } });
      return el("label", { className: "check", title }, i, el("span", {}, label));
    };
    const more = el(
      "details",
      { open: form.more, on: { toggle: () => keep({ more: more.open }) } },
      el("summary", {}, "More"),
      check("Stays in place", "inPlace", "No travel across the floor. Most animations in the game stay in place"),
      check("Upper body only", "upperBodyOnly", "The legs held still, for a wave, a phone or a gesture"),
      models.length > 1 && field("Model", pick(model.id, models.map((m) => [m.id, m.label]), (v) => (keep({ model: v }), draw())), "The service's models: the lighter ones are cheaper or quicker"),
    );
    out.push(more);
    if (state.key === "none") out.push(notice("Making an animation from words uses Uthana, a paid service. You need a key of your own from uthana.com.", "Add Key", "addKey", "Saved once, for every EDGE tool on this PC"));
    else if (state.key === "denied") out.push(notice("You told REDcode that EDGEanim may not use the Uthana key. You can change that in REDcode's Keys view.", "Show Keys", "keys", "Right-click Uthana there, and choose Forget Tool Permissions for This Key"));
    else {
      const go = () => ask("words", { prompt: form.prompt, seconds: asked(), model: model.id, inPlace: form.inPlace, upperBodyOnly: form.upperBodyOnly });
      const make = el("button", { id: "make", on: { click: go } }, ...(state.making === "words" ? [el("span", { className: "spin" }), el("span", { id: "time" }, "Making…")] : []));
      price = () => {
        const n = asked();
        const range = n !== seconds() ? `. It makes ${model.min} to ${model.max} whole seconds, so this one is ${n}` : "";
        make.title = `Makes it and puts it on the Desk. The service charges only for a finished animation${range}`;
        if (state.making !== "words") make.textContent = `Make ${n} s, about $${model.costs[n].toFixed(2)}`;
      };
      price();
      out.push(make);
    }
    page.replaceChildren(...out);
    ready();
    if (at !== null) {
      const p = document.getElementById("prompt");
      p?.focus();
      p?.setSelectionRange(at, at);
    }
  };
  /** Make is pressed only with words to send. */
  const ready = () => {
    const b = document.getElementById("make");
    if (b) b.disabled = !!state.making || !form.prompt.trim();
  };
  const tell = () => {
    const t = document.getElementById("time");
    if (t) t.textContent = `${stage || (state.making === "words" ? "Making" : "Opening")}… ${Math.round((Date.now() - since) / 1000)} s`;
  };

  window.addEventListener("message", ({ data: m }) => {
    if (m.type === "state") {
      if (m.making && !state.making) {
        since = Date.now();
        stage = "";
      }
      state = m;
      clearInterval(timer);
      if (m.making) timer = setInterval(tell, 1000);
      draw();
    } else if (m.type === "stage") {
      stage = m.text;
      tell();
    } else if (m.type === "focus") document.getElementById("prompt")?.focus();
    // A name is for one animation: the next takes its own.
    else if (m.type === "made") keep({ name: "", ...(m.how === "words" ? { prompt: "" } : {}) });
  });
  draw();
  send("ready");
})();
