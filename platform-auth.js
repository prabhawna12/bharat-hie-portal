/* ============================================================================
   Platform auth bridge
   Routes the portal header's "Log in" / "Register" / "Admin" buttons to the
   real Bharat HIE platform at /app (Supabase-backed login + role dashboards),
   instead of the old in-browser demo login. The 111 service tiles are untouched.
   Capture-phase listener so it runs before the demo login handlers.
   ========================================================================== */
(function () {
  "use strict";
  var MAP = { "log in": "", "login": "", "sign in": "", "register": "#register", "admin": "#admin" };

  function handler(e) {
    var el = e.target && e.target.closest ? e.target.closest("button, a") : null;
    if (!el) return;
    var t = (el.textContent || "").replace(/\s+/g, " ").trim().toLowerCase();
    if (!(t in MAP)) return;
    // Only the top header / banner auth buttons — never the hero "Register now" CTAs.
    if (!el.closest("header, [role=\"banner\"], .topbar, .site-header, .appbar")) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    e.stopPropagation();
    window.location.href = "/app/" + MAP[t];
  }

  document.addEventListener("click", handler, true);
})();
