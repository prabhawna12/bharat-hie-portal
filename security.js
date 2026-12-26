/* Bharat HIE Portal — injects "Blockchain-based secure data system" trust
   messaging in a few places (under-header bar, floating badge, footer line).
   Body/header/footer level so the SPA re-render does not wipe it; a light
   guard re-adds the bar/footer if they ever get removed. */
(function () {
  "use strict";
  if (window.__bchainLoaded) return; window.__bchainLoaded = true;

  var CHAIN = '<svg viewBox="0 0 24 24"><path d="M9 12a3 3 0 0 1 3-3h3a3 3 0 0 1 0 6h-1"/><path d="M15 12a3 3 0 0 1-3 3H9a3 3 0 0 1 0-6h1"/></svg>';
  var SHIELD = '<svg viewBox="0 0 24 24"><path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z"/><path d="M9 12l2 2 4-4"/></svg>';

  function bar() {
    if (document.querySelector(".bchain-bar")) return;
    var header = document.querySelector("header");
    if (!header) return;
    var d = document.createElement("div");
    d.className = "bchain-bar";
    d.innerHTML = SHIELD +
      '<span><b>Blockchain-based secure data system</b>' +
      '<span class="bc-long"> — every health record is encrypted, tamper-proof &amp; auditable.</span></span>';
    header.insertAdjacentElement("afterend", d);
  }

  function footerLine() {
    if (document.querySelector(".bchain-foot")) return;
    var f = document.querySelector("footer");
    if (!f) return;
    var p = document.createElement("div");
    p.className = "bchain-foot";
    p.innerHTML = CHAIN + ' Powered by a <b>blockchain-based, tamper-proof secure data system</b> — consent-driven and ABDM-aligned.';
    f.appendChild(p);
  }

  function badge() {
    if (document.querySelector(".bchain-fab")) return;
    var b = document.createElement("button");
    b.className = "bchain-fab";
    b.innerHTML = CHAIN + ' Blockchain-secured';
    var pop = document.createElement("div");
    pop.className = "bchain-pop";
    pop.innerHTML =
      '<h4>' + SHIELD + 'Blockchain-based secure data</h4>' +
      'Your health data is protected by a blockchain-backed security layer:' +
      '<ul>' +
        '<li>Every record is cryptographically sealed — tamper-proof &amp; auditable.</li>' +
        '<li>Access is consent-based and fully logged.</li>' +
        '<li>Encrypted end-to-end, aligned with ABDM / ABHA.</li>' +
      '</ul>';
    document.body.appendChild(pop);
    document.body.appendChild(b);
    b.addEventListener("click", function (e) {
      e.stopPropagation();
      pop.classList.toggle("open");
    });
    document.addEventListener("click", function (e) {
      if (!pop.contains(e.target) && e.target !== b) pop.classList.remove("open");
    });
  }

  function heroBadge() {
    var txt = document.querySelector(".bx-txt");
    if (!txt || txt.querySelector(".bchain-hero")) return;
    var d = document.createElement("div");
    d.className = "bchain-hero";
    d.innerHTML = SHIELD +
      '<span><b>Blockchain-based secure data system</b>' +
      '<small>Every health record is encrypted, tamper-proof &amp; auditable.</small></span>';
    var lead = txt.querySelector(".bx-lead");
    if (lead) lead.insertAdjacentElement("afterend", d);
    else txt.appendChild(d);
  }

  function mount() { bar(); heroBadge(); footerLine(); }  /* bottom-left badge removed — shown in hero + bar instead */

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();
  // persistent guard: re-add elements whenever the SPA re-renders (debounced)
  var sched = null;
  function ensure() { if (sched) return; sched = setTimeout(function () { sched = null; mount(); }, 200); }
  if (document.body) new MutationObserver(ensure).observe(document.body, { childList: true, subtree: true });
})();
