// The flash of buttons.css on each click, a script's too: .hit for 100 ms. Once per page.
"use strict";
(() => {
  const flash = (b) => {
    b.classList.add("hit");
    setTimeout(() => b.classList.remove("hit"), 100);
  };
  // Before the page's own handlers: one may draw its buttons again at once, and the press would be lost with the old button.
  document.addEventListener(
    "click",
    (e) => {
      const b = e.target instanceof Element ? e.target.closest("button") : null;
      if (!b || b.disabled) return;
      flash(b);
      const at = b.getBoundingClientRect();
      setTimeout(() => {
        if (b.isConnected) return;
        const now = document.elementFromPoint(at.left + at.width / 2, at.top + at.height / 2)?.closest("button");
        if (now && now.textContent === b.textContent) flash(now);
      });
    },
    true,
  );
})();
