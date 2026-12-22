/* ============================================================================
   Final portal layout & behaviour
   1. Service click opens the module dashboard directly (no "Open …" button).
   2. Home page order: hero banner, modules, FAQ, then the rest. Key-figure
      numbers and the footer phone / contact strip are removed.
   3. Leftover "Demo" labels are stripped from visible text.
   Loaded last, after every module file.
   ========================================================================== */
(function () {
  "use strict";
  var LAUNCH = ".cn-launch,.gs-launch,.jb-launch,.mj-launch";

  /* ---------- styles ---------- */
  var css = document.createElement("style");
  css.textContent = [
    LAUNCH + "{display:none!important}",
    "html.al-pending .ss-modal,html.al-pending .scrim{opacity:0!important;pointer-events:none!important}",
    '[data-a="jump"][data-j="contact"]{display:none!important}',
    ".bf-help,.bf-bt .sp+span{display:none!important}",
    ".bx-k3,#home-stats,.stats{display:none!important}",
    ".hfaq{padding:28px 0 8px}.hfaq h2{margin:4px 0 6px}.hfaq .faq-grp{margin:16px 0 6px;font-size:15px;color:#14213D}",
    ".hfaq .faq-search{margin:10px 0 4px}",".al-top{padding-top:26px}","@media(max-width:560px){html body .ss-tile b.ss-long{font-size:14px!important}}"
  ].join("");
  document.head.appendChild(css);

  /* ---------- 1. open the module directly ---------- */
  function visible(el) { return !!(el && (el.offsetWidth || el.offsetHeight || el.getClientRects().length)); }
  /* when the module is closed, go back to where the person picked the service */
  var backY = 0, fromHome = false;
  function watchClose() {
    var tries = 0;
    (function find() {
      var r = [].filter.call(document.querySelectorAll('body > [id$="-root"]'), function (x) { return x.classList.contains("on") || getComputedStyle(x).display !== "none"; })[0];
      if (!r) { if (++tries < 20) setTimeout(find, 50); return; }
      var ob = new MutationObserver(function () {
        if (r.classList.contains("on") && getComputedStyle(r).display !== "none") return;
        ob.disconnect();
        if (fromHome) { fromHome = false; var hb = document.querySelector('[data-a="home"]'); if (hb) { hb.click(); setTimeout(function () { window.scrollTo(0, backY); }, 60); } }
      });
      ob.observe(r, { attributes: true, attributeFilter: ["class", "style"] });
    })();
  }
  window.addEventListener("click", function (e) {
    var t0 = e.target.closest && e.target.closest('[data-a="svc-pick"]'); if (t0) { backY = window.scrollY; fromHome = !!document.querySelector("#services") && !t0.closest("#i1-root"); setTimeout(watchClose, 400); }
  }, true);
  document.addEventListener("click", function (e) {
    var t = e.target.closest && e.target.closest('[data-a="svc-pick"]'); if (!t) return;
    document.documentElement.classList.add("al-pending");
    var tries = 0;
    (function poll() {
      var m = document.querySelector(".ss-modal"), b = m && m.querySelector(LAUNCH);
      if (b) {
        b.click(); watchClose();
        var x = m.querySelector('[data-a="close"]'); if (x) x.click();
        setTimeout(function () { document.documentElement.classList.remove("al-pending"); }, 50);
        return;
      }
      if (++tries > 30) { document.documentElement.classList.remove("al-pending"); return; }
      setTimeout(poll, 30);
    })();
  }, true);
  /* module pages reached any other way (search, "All dashboards"): open once */
  function autoOpen(root) {
    var list = root.querySelectorAll ? root.querySelectorAll(LAUNCH) : [];
    for (var i = 0; i < list.length; i++) {
      var b = list[i]; if (b.__al) continue; b.__al = 1;
      if (b.closest(".ss-modal")) continue;           // handled by the click path above
      if (!b.closest("section.sd, .sd-head, section.fx, .md-head")) continue; // only on a service's own page
      setTimeout(function (btn) { return function () { if (!document.body.contains(btn)) return; btn.click(); watchClose(); }; }(b), 0);
    }
  }

  /* ---------- 3. strip leftover "Demo" labels ---------- */
  var RX = [
    [/\s*\((?:demo|Demo|DEMO)\b[^)]{0,40}\)/g, ""],
    [/\b(?:Demo|DEMO)\s*·\s*/g, ""],
    [/\s*·\s*(?:demo|Demo|DEMO)\b(?![-\w])/g, ""],
    [/\b(?:Demo|DEMO) (?=[A-Z0-9])/g, ""],
    [/डेमो\s*·\s*/g, ""],
    [/Prototype for discussion · Demonstration data/g, ""],
    [/Demonstration build with sample data\.?\s*/gi, ""],
    [/No real citizen records are shown\.?\s*/gi, ""],
    [/Demo figures are simulated for the pilot\.?\s*/gi, ""],
    [/Demo form\.\s*/g, ""],
    [/\s*\bin (?:this|the) demo\b/gi, ""],
    [/\s*\bfor (?:this|the) demo\b/gi, ""],
    [/\s*\(synthetic\)/gi, ""],
    [/\bsimulated for the pilot\b\.?/gi, ""],
    [/\s*·?\s*\bsample data\b/gi, ""]
  ];
  var SKIP = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, INPUT: 1, CODE: 1, PRE: 1 };
  function cleanText(root) {
    if (!root) return;
    if (root.nodeType === 3) { fix(root); return; }
    if (root.nodeType !== 1 || SKIP[root.tagName]) return;
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), n;
    while ((n = w.nextNode())) { var p = n.parentNode; if (p && !SKIP[p.tagName]) fix(n); }
    var pills = root.querySelectorAll ? root.querySelectorAll(".cn-pill,.pill,.jb-pill,small,span") : [];
    for (var i = 0; i < pills.length; i++) { var tx = pills[i].textContent.trim(); if (/^(?:Demo|DEMO|Demo listing|Demo patient|demo)$/.test(tx)) pills[i].style.display = "none"; }
  }
  function nbHyphen(root) { var bs = root.querySelectorAll ? root.querySelectorAll(".ss-tile b") : []; for (var i = 0; i < bs.length; i++) { var t = bs[i].textContent; if (/\b[a-zA-Z]-[A-Z]/.test(t)) bs[i].textContent = t = t.replace(/\b([a-zA-Z])-([A-Z])/g, "$1\u2011$2"); if (Math.max.apply(null, t.split(/\s+/).map(function (w) { return w.length; })) >= 13) { bs[i].classList.add("ss-long"); if (window.innerWidth <= 560) bs[i].style.setProperty("font-size", "14px", "important"); } } }
  function fix(n) { var v = n.nodeValue; if (!v || !/demo|डेमो|Demonstration data|synthetic|sample data/i.test(v)) return; var o = v; RX.forEach(function (r) { v = v.replace(r[0], r[1]); }); if (v !== o) n.nodeValue = v; }

  var busy = false, queue = [];
  var mo = new MutationObserver(function (muts) {
    muts.forEach(function (m) { for (var i = 0; i < m.addedNodes.length; i++) queue.push(m.addedNodes[i]); if (m.type === "characterData") queue.push(m.target); });
    if (busy) return; busy = true;
    requestAnimationFrame(function () { var q = queue; queue = []; busy = false; q.forEach(function (nd) { cleanText(nd); if (nd.nodeType === 1) nbHyphen(nd); if (nd.nodeType === 1) autoOpen(nd); }); });
  });
  function start() { mo.observe(document.body, { childList: true, subtree: true }); cleanText(document.body); }
  if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);

  /* ---------- 2. home page: modules → FAQ → the rest ---------- */
  function faqHtml() {
    if (typeof FAQS === "undefined") return "";
    var tt = function (s) { try { return t(s); } catch (e) { return s; } }, es = function (s) { try { return esc(s); } catch (e) { return String(s); } };
    return '<section class="sec hfaq" id="faq-home" aria-labelledby="hfaqh"><span class="eyebrow">' + es(tt("FAQ & help")) + '</span><h2 id="hfaqh">' + es(tt("Frequently asked questions")) + "</h2>" +
      FAQS.map(function (g) { return '<h3 class="faq-grp">' + es(tt(g[0])) + '</h3><div class="faq">' + g[1].map(function (q) { return "<details><summary>" + es(tt(q[0])) + "</summary><p>" + es(tt(q[1])) + "</p></details>"; }).join("") + "</div>"; }).join("") + "</section>";
  }
  function reorder(h) {
    try {
      var tpl = document.createElement("template"); tpl.innerHTML = h; var R = tpl.content;
      var svc = R.querySelector("#services"); if (!svc) return h;
      var hmain = svc.parentElement;
      R.querySelectorAll(".bx-k3,.stats").forEach(function (e) { e.remove(); });
      var faq = document.createElement("template"); faq.innerHTML = faqHtml();
      /* modules first: pull the services block (and its wrapper) to the very top */
      var top = document.createElement("div"); top.className = "hgrid al-top"; var inner = document.createElement("div"); inner.className = "hmain"; top.appendChild(inner);
      inner.appendChild(svc); inner.appendChild(faq.content);
      R.insertBefore(top, R.firstChild);
      /* hero (PM photo banner) stays at the very top, above the modules */
      var hero = R.querySelector(".bx-photo"); if (hero) R.insertBefore(hero, R.firstChild);
      if (hmain && !hmain.children.length) { var g = hmain.closest(".hgrid"); if (g && g !== top) g.remove(); }
      return tpl.innerHTML;
    } catch (e) { return h; }
  }
  function wrapHome() {
    var oh = window.bhHome; if (typeof oh !== "function" || oh.__final) return;
    var nh = function () { return reorder(oh.apply(this, arguments)); }; nh.__final = 1; window.bhHome = nh;
  }
  function wrapFooter() {
    var of = window.bhFooter; if (typeof of !== "function" || of.__final) return;
    var nf = function () { var h = of.apply(this, arguments); try { var tpl = document.createElement("template"); tpl.innerHTML = h; tpl.content.querySelectorAll(".bf-help").forEach(function (e) { e.remove(); }); var bt = tpl.content.querySelector(".bf-bt"); if (bt) { var s = bt.querySelectorAll("span"); if (s.length) s[s.length - 1].remove(); } var f = tpl.content.querySelector("#contact"); if (f) f.removeAttribute("id"); return tpl.innerHTML; } catch (e) { return h; } };
    nf.__final = 1; window.bhFooter = nf;
  }
  wrapHome(); wrapFooter();
  function rerender() { try { if (typeof render === "function") render(); } catch (e) {} }
  if (document.readyState === "complete") rerender(); else window.addEventListener("load", function () { wrapHome(); wrapFooter(); rerender(); });
})();
