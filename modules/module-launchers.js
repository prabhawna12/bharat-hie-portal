/* ============================================================================
   Bharat HIE Portal — external module launchers
   Some services open a full dedicated workspace (its own page) instead of an
   in-portal panel. This maps those service tiles (data-a="svc-pick" data-s=KEY)
   to the module page and opens it in a new tab. Pure front-end, no backend.
   Add a line to MAP to wire another module. Load before final.js.

   Two kinds of target:
     • Full standalone workspaces (rabies / tobacco / ngo) — real, offline apps.
     • Service previews (preview/?mod=KEY) — a rich preview of a module whose
       full interactive workspace connects once its backend service is live.
   Also injects one "All Health Services" entry that opens the preview hub, so
   every module is reachable even if its service has no tile in the catalog.
   ========================================================================== */
(function () {
  "use strict";
  if (window.__bhModuleLaunchers) return; window.__bhModuleLaunchers = 1;

  var PREVIEW = "modules/preview/index.html";

  // service key (data-s) -> workspace page (relative to the portal root)
  var MAP = {
    // --- Full offline standalone workspaces (real, working apps) ------------
    nrcp: "modules/rabies/standalone/index.html",   // Rabies Control (NRCP)
    ntcp: "modules/tobacco/standalone/index.html",  // Tobacco Control (NTCP)
    ngo:  "modules/ngo/standalone/index.html",       // NGOs — field services workspace

    // --- Service previews: the full workspace connects once its backend is --
    //     live. Each key below is the exact portal service tile for that module.
    nutri:    PREVIEW + "?mod=ainutrition",  // AI Nutrition Calculator
    mental:   PREVIEW + "?mod=mindcare",     // Mental health services -> MindCare
    nipi:     PREVIEW + "?mod=anemia",       // Anaemia & Nutrition
    matru:    PREVIEW + "?mod=matrujyoti",   // Matrujyoti: Mother & Child
    env:      PREVIEW + "?mod=envhealth",    // Environmental health
    meddel:   PREVIEW + "?mod=meddelivery",  // Medicine Delivery at Doorstep
    agri:     PREVIEW + "?mod=agri",         // Agriculture Awareness & Solutions
    brucella: PREVIEW + "?mod=nadcp",        // Bovine Brucellosis (NADCP)
    dental:   PREVIEW + "?mod=dental",       // Dental clinics -> DentalCare Portal
    crvs:     PREVIEW + "?mod=birthdeath",   // Birth & death registration
    govhosp:  PREVIEW + "?mod=govhosp",      // Government hospitals
    meddir:   PREVIEW + "?mod=meddir",       // Medicine Directory
    stemcell: PREVIEW + "?mod=stemcell",     // Stem cell labs
    pharmacy: PREVIEW + "?mod=pharmacy",     // Pharmacies -> Pharmacy Management
    pet:      PREVIEW + "?mod=mypet",        // My Pet: Care & Awareness
    aarti:    PREVIEW + "?mod=liveaarti"      // Ashrams & Temples: Live Aarti
  };

  // Register on window in CAPTURE phase, before rolegate.js, so this runs first
  // and intercepts the tile click for module services only (others fall through
  // to the portal's normal role gate untouched).
  window.addEventListener("click", function (e) {
    var t = e.target && e.target.closest && e.target.closest('[data-a="svc-pick"]');
    if (!t) return;
    var k = t.getAttribute("data-s");
    if (!k || !MAP[k]) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    window.open(MAP[k], "_blank", "noopener");
  }, true);

  // --- "All Health Services" entry: a small fixed pill that opens the hub ----
  function injectHubButton() {
    if (document.getElementById("bh-hub-fab")) return;
    var a = document.createElement("a");
    a.id = "bh-hub-fab";
    a.href = PREVIEW;
    a.target = "_blank";
    a.rel = "noopener";
    a.setAttribute("aria-label", "Open all health service modules");
    a.innerHTML = '<span style="font-size:17px;line-height:1">🏥</span>' +
                  '<span>All Health Services</span>' +
                  '<span style="background:rgba(255,255,255,.22);border-radius:999px;padding:1px 8px;font-size:12px;font-weight:700">16</span>';
    a.style.cssText = [
      "position:fixed", "left:14px", "bottom:84px", "z-index:2147483000",
      "display:inline-flex", "align-items:center", "gap:9px",
      "padding:11px 16px", "border-radius:999px",
      "background:linear-gradient(120deg,#0d6b63,#124e8c)", "color:#fff",
      "font:600 14px/1 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif",
      "box-shadow:0 6px 20px rgba(16,40,74,.28)", "text-decoration:none",
      "cursor:pointer", "border:1px solid rgba(255,255,255,.18)"
    ].join(";");
    a.addEventListener("mouseenter", function(){ a.style.transform = "translateY(-2px)"; });
    a.addEventListener("mouseleave", function(){ a.style.transform = "none"; });
    a.style.transition = "transform .12s ease";
    (document.body || document.documentElement).appendChild(a);
  }
  if (document.body) injectHubButton();
  else document.addEventListener("DOMContentLoaded", injectHubButton);
})();
