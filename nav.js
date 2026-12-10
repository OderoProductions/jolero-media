/* ============================================================
   JOLERO MEDIA — nav.js  (project pages and the privacy page)

   The full site menu on the inner pages: on phones, the menu button opens
   the same full-screen menu as the homepage. Same behaviour as the
   homepage's script.js, without everything else that file does.
   ============================================================ */

(function () {
  "use strict";
  var nav = document.querySelector(".nav");
  var toggle = document.querySelector(".nav-toggle");
  var menu = document.getElementById("mobile-menu");
  if (!nav || !toggle || !menu) return;

  function setMenu(open) {
    nav.classList.toggle("is-menu-open", open);
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    menu.hidden = !open;
    document.body.style.overflow = open ? "hidden" : "";
  }

  toggle.addEventListener("click", function () {
    setMenu(toggle.getAttribute("aria-expanded") !== "true");
  });
  menu.addEventListener("click", function (e) {
    if (e.target.closest("a")) setMenu(false);
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && !menu.hidden) {
      setMenu(false);
      toggle.focus();
    }
  });
})();
