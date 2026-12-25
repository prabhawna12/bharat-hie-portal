/* Premium design layer behaviour (styles live in premium.css).
   - header shadow when the page is scrolled
   - a heading and one-line intro above the 111 services
   - service icons load immediately (no blank tiles while scrolling)
   The home-page hero is not touched. */
(function () {
  "use strict";
  function onScroll() { var h = document.querySelector("header.lx-hdr"); if (h) h.classList.toggle("pm-scrolled", window.scrollY > 8); }
  window.addEventListener("scroll", onScroll, { passive: true });
  function decorate() {
    onScroll();
    var eye = document.querySelector("#services .sec-h .wwo-eye");
    if (eye && !document.querySelector("#services .pm-h2")) {
      var box = eye.parentNode;
      var h = document.createElement("h2"); h.className = "pm-h2"; h.innerHTML = "111 services. <em>One connected health system.</em>";
      var p = document.createElement("p"); p.className = "pm-sub"; p.textContent = "Every service a citizen, family or provider needs, from ABHA and doctors to medicines, schemes and records, in one place.";
      box.appendChild(h); box.appendChild(p);
    }
    document.querySelectorAll('#services .ss-tile img[loading="lazy"]').forEach(function (i) { i.loading = "eager"; });
  }
  var t = 0;
  new MutationObserver(function () { clearTimeout(t); t = setTimeout(decorate, 60); }).observe(document.documentElement, { childList: true, subtree: true });
  if (document.readyState !== "loading") decorate(); else document.addEventListener("DOMContentLoaded", decorate);
})();
