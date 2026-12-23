/* ============================================================================
   Bharat HIE Portal — service tile launchers
   These are existing service tiles in the home-page catalog
   (data-a="svc-pick" data-s=KEY) — NOT a separate module list. For the tiles
   below, the normal in-portal role gate is bypassed and the tile opens its
   target in a new tab:
     • 3 tiles open a full offline standalone app bundled in the repo.
     • 16 tiles open their LIVE cloud backend (deployed on the project VM),
       e.g. the Matrujyoti tile opens the running Matrujyoti service.
   Every other tile falls through to the portal's normal behaviour untouched.
   Add a line to MAP to wire another tile. Load before final.js.
   ========================================================================== */
(function () {
  "use strict";
  if (window.__bhModuleLaunchers) return; window.__bhModuleLaunchers = 1;

  // Live backend host (cloud VM). HTTP only — nip.io has no TLS yet.
  var LIVE_HOST = "130.131.219.159.nip.io";
  function live(slug) { return "http://" + slug + "." + LIVE_HOST + "/"; }

  // service key (data-s) -> target to open in a new tab
  var MAP = {
    // --- Full offline standalone workspaces (real, working apps) ------------
    nrcp: "modules/rabies/standalone/index.html",   // Rabies Control (NRCP)
    ntcp: "modules/tobacco/standalone/index.html",  // Tobacco Control (NTCP)
    ngo:  "modules/ngo/standalone/index.html",       // NGOs — field services workspace

    // --- Live cloud services: the existing catalog tile opens the deployed --
    //     backend directly. Left = home-page tile key, right = live service.
    nutri:    live("ainutrition"),  // AI Nutrition Calculator
    mental:   live("mentalhealth"), // Mental health services -> MindCare
    nipi:     live("anemia"),       // Anaemia & Nutrition
    matru:    live("matrujyoti"),   // Matrujyoti: Mother & Child
    env:      live("envhealth"),    // Environmental health
    meddel:   live("meddelivery"),  // Medicine Delivery at Doorstep
    agri:     live("agri"),         // Agriculture Awareness & Solutions
    brucella: live("nadcp"),        // Bovine Brucellosis (NADCP)
    dental:   live("dental"),       // Dental clinics -> DentalCare Portal
    crvs:     live("birthdeath"),   // Birth & death registration
    govhosp:  live("govhosp"),      // Government hospitals
    meddir:   live("meddir"),       // Medicine Directory
    stemcell: live("stemcell"),     // Stem cell labs
    pharmacy: live("pharmacy"),     // Pharmacies -> Pharmacy Management
    pet:      live("mypet"),        // My Pet: Care & Awareness
    aarti:    live("liveaarti")      // Ashrams & Temples: Live Aarti
  };

  // Register on window in CAPTURE phase, before rolegate.js, so this runs first
  // and intercepts the tile click for the mapped services only (all other tiles
  // fall through to the portal's normal role gate untouched).
  window.addEventListener("click", function (e) {
    var t = e.target && e.target.closest && e.target.closest('[data-a="svc-pick"]');
    if (!t) return;
    var k = t.getAttribute("data-s");
    if (!k || !MAP[k]) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    window.open(MAP[k], "_blank", "noopener");
  }, true);
})();
