// Ctrl+Z and Ctrl+Y in a text box take back what was typed there. VS Code cancels both keys on every webview page and runs
// its own Undo, so the text stayed. Only while words are being typed: after Enter, or once the box is left, the keys are
// the page's and VS Code's again, so Ctrl+Z right after a value is set still takes the value back. Once the box reads as it
// did before the typing, one more Ctrl+Z does nothing: the browser would go on to another box's words. Once per page.
"use strict";
(() => {
  let typing = null;
  let before = "";
  const isText = (t) => t instanceof HTMLTextAreaElement || (t instanceof HTMLInputElement && !/^(range|checkbox|radio|button|submit|color|file)$/.test(t.type));
  const over = () => (typing = null);
  document.addEventListener("beforeinput", (e) => isText(e.target) && e.target !== typing && (before = e.target.value), true);
  document.addEventListener("input", (e) => (typing = isText(e.target) ? e.target : null), true);
  document.addEventListener("change", over, true);
  document.addEventListener("focusout", over, true);
  document.addEventListener("keydown", (e) => e.key === "Enter" && e.target instanceof HTMLInputElement && over(), true);
  // VS Code listens on the window, after the page: the key stops here, before the box's own handlers, and the box's undo runs.
  document.addEventListener("keydown", (e) => {
    if (typing && typing === e.target && (e.ctrlKey || e.metaKey) && !e.altKey && /^[zy]$/i.test(e.key)) {
      e.stopPropagation();
      if (e.key.toLowerCase() === "z" && !e.shiftKey && typing.value === before) e.preventDefault();
    }
  }, true);
})();
