/* Country picker with search.
   Clicking the country box in the header opens a panel with a search field
   (type a country name or code), regions and flags, instead of the long
   native list. Choosing a country sets the original <select id="ctry"> and
   fires its change event, so the portal updates exactly as before.
   Keyboard: ↑ ↓ to move, Enter to choose, Esc to close. */
(function () {
  "use strict";
  var pop = null, sel = null, act = 0, items = [];
  function es(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function norm(s) { return String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""); }
  function list() {
    var out = []; if (!sel) return out;
    [].forEach.call(sel.querySelectorAll("optgroup"), function (g) { [].forEach.call(g.querySelectorAll("option"), function (o) { var t = o.textContent.trim(), m = t.match(/^(\S+)\s+(.*)$/); out.push({ v: o.value, flag: m ? m[1] : "", name: m ? m[2] : t, r: g.label }); }); });
    if (!out.length) [].forEach.call(sel.options, function (o) { out.push({ v: o.value, flag: "", name: o.textContent.trim(), r: "" }); });
    return out;
  }
  function draw(q) {
    var all = list(), nq = norm(q || "").trim();
    items = all.filter(function (x) { return !nq || norm(x.name).indexOf(nq) >= 0 || norm(x.v) === nq || norm(x.r).indexOf(nq) === 0; });
    if (nq) items.sort(function (a, b) { return (norm(a.name).indexOf(nq) === 0 ? 0 : 1) - (norm(b.name).indexOf(nq) === 0 ? 0 : 1); });
    else { var india = items.filter(function (x) { return x.v === "IN"; }); items = india.concat(items.filter(function (x) { return x.v !== "IN"; })); }
    act = Math.min(act, Math.max(0, items.length - 1));
    var h = "", last = null;
    items.forEach(function (x, i) {
      var grp = nq ? "" : (i === 0 && x.v === "IN" ? "Suggested" : x.r);
      if (grp && grp !== last) { h += '<div class="cs-grp">' + es(grp) + "</div>"; last = grp; }
      h += '<button type="button" class="cs-it' + (i === act ? " act" : "") + (x.v === sel.value ? " cur" : "") + '" data-cs="' + es(x.v) + '" data-i="' + i + '"><span class="cs-f">' + es(x.flag) + '</span><span class="cs-n">' + es(x.name) + '</span><small>' + es(x.r) + "</small>" + (x.v === sel.value ? '<b class="cs-ok">✓</b>' : "") + "</button>";
    });
    pop.querySelector(".cs-list").innerHTML = h || '<div class="cs-none">No country matches “' + es(q) + "”</div>";
    pop.querySelector(".cs-count").textContent = items.length + " of " + all.length;
    var a = pop.querySelector(".cs-it.act"); if (a) a.scrollIntoView({ block: "nearest" });
  }
  function open() {
    sel = document.getElementById("ctry"); if (!sel) return;
    if (!pop) {
      pop = document.createElement("div"); pop.className = "cs-pop"; pop.setAttribute("role", "dialog"); pop.setAttribute("aria-label", "Choose country");
      pop.innerHTML = '<div class="cs-head"><div class="cs-sbox"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg><input type="search" class="cs-q" placeholder="Search country…" aria-label="Search country" autocomplete="off"><button type="button" class="cs-go" data-cs-go>Search</button></div><button type="button" class="cs-x" aria-label="Close" data-cs-x>✕</button></div><div class="cs-meta"><span class="cs-count"></span><span>↑ ↓ to move · Enter to choose</span></div><div class="cs-list" role="listbox"></div>';
      document.body.appendChild(pop);
      var q = pop.querySelector(".cs-q");
      q.addEventListener("input", function () { act = 0; draw(q.value); });
      q.addEventListener("keydown", function (e) {
        if (e.key === "ArrowDown") { e.preventDefault(); act = Math.min(items.length - 1, act + 1); draw(q.value); }
        else if (e.key === "ArrowUp") { e.preventDefault(); act = Math.max(0, act - 1); draw(q.value); }
        else if (e.key === "Enter") { e.preventDefault(); if (items[act]) choose(items[act].v); }
        else if (e.key === "Escape") { close(); }
      });
      pop.addEventListener("click", function (e) {
        var b = e.target.closest("[data-cs]"); if (b) return choose(b.getAttribute("data-cs"));
        if (e.target.closest("[data-cs-x]")) return close();
        if (e.target.closest("[data-cs-go]")) { act = 0; draw(q.value); if (items.length === 1) choose(items[0].v); else q.focus(); }
      });
    }
    var w = sel.closest(".ctry-wrap") || sel, r = w.getBoundingClientRect();
    pop.style.top = Math.round(r.bottom + 8) + "px"; pop.style.left = Math.round(Math.max(8, Math.min(r.left, window.innerWidth - 388))) + "px";
    act = 0; var qi = pop.querySelector(".cs-q"); qi.value = ""; draw("");
    pop.classList.add("on"); setTimeout(function () { qi.focus(); }, 10);
  }
  function close() { if (pop) pop.classList.remove("on"); }
  function choose(v) {
    sel = document.getElementById("ctry"); close(); if (!sel || sel.value === v) return;
    sel.value = v; sel.dispatchEvent(new Event("change", { bubbles: true }));
  }
  function hit(e) { var t = e.target; return t && t.closest && (t.id === "ctry" || t.closest(".ctry-wrap")) && !t.closest(".cs-pop"); }
  document.addEventListener("mousedown", function (e) { if (hit(e)) { e.preventDefault(); e.stopPropagation(); if (pop && pop.classList.contains("on")) close(); else open(); } else if (pop && pop.classList.contains("on") && !e.target.closest(".cs-pop")) close(); }, true);
  document.addEventListener("click", function (e) { if (hit(e)) { e.preventDefault(); } }, true);
  document.addEventListener("touchstart", function (e) { if (hit(e)) { e.preventDefault(); open(); } }, { capture: true, passive: false });
  document.addEventListener("keydown", function (e) { if (e.target && e.target.id === "ctry" && (e.key === "Enter" || e.key === " " || e.key === "ArrowDown")) { e.preventDefault(); open(); } if (e.key === "Escape") close(); }, true);
  window.addEventListener("resize", close); window.addEventListener("scroll", function () { if (pop && pop.classList.contains("on") && window.innerWidth > 640) close(); }, { passive: true });

  var css = document.createElement("style");
  css.textContent = [
    ".cs-pop{position:fixed;z-index:100001;width:380px;max-width:calc(100vw - 16px);max-height:min(560px,calc(100vh - 110px));display:none;flex-direction:column;background:#fff;border:1px solid #DCE3EE;border-radius:18px;box-shadow:0 24px 60px -20px rgba(15,23,42,.45);overflow:hidden;font-family:inherit}",
    ".cs-pop.on{display:flex}",
    ".cs-head{display:flex;gap:8px;align-items:center;padding:12px 12px 8px}",
    ".cs-sbox{flex:1;display:flex;align-items:center;gap:6px;border:1.5px solid #CBD5E1;border-radius:12px;padding:0 4px 0 10px;background:#F8FAFC}.cs-sbox:focus-within{border-color:#1D4ED8;background:#fff}",
    ".cs-sbox svg{width:18px;height:18px;fill:none;stroke:#64748B;stroke-width:2.2;stroke-linecap:round;flex:none}",
    ".cs-q{flex:1 1 0;width:0!important;min-width:0!important;border:0!important;outline:0!important;background:transparent!important;padding:10px 4px!important;font:600 15px inherit!important;font-family:inherit!important;color:#0F172A!important;box-shadow:none!important}",
    ".cs-go{border:1px solid #D1D5DB!important;background:#fff!important;color:#1F2937!important;border-radius:9px!important;padding:6px 12px!important;font:700 13px inherit!important;font-family:inherit!important;cursor:pointer}",
    ".cs-x{border:0!important;background:#F2F2F4!important;color:#334155!important;width:34px;height:34px;border-radius:50%!important;cursor:pointer;font-size:14px}",
    ".cs-meta{display:flex;justify-content:space-between;padding:0 14px 6px;font-size:11.5px;color:#94A3B8}",
    ".cs-list{overflow:auto;padding:0 6px 8px}",
    ".cs-grp{position:sticky;top:0;background:#fff;font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#1D4ED8;padding:8px 10px 4px}",
    ".cs-it{display:grid!important;grid-template-columns:34px 1fr auto auto;align-items:center;gap:8px;width:100%;text-align:left;border:0!important;background:#fff!important;color:#0F172A!important;border-radius:10px!important;padding:7px 10px!important;cursor:pointer;font:500 14.5px inherit!important;font-family:inherit!important;box-shadow:none!important}",
    ".cs-it:hover,.cs-it.act{background:#F1F1F3!important;outline:1px solid #E2E2E6}.cs-it.cur .cs-n{font-weight:800}",
    ".cs-f{font-size:22px;line-height:1}.cs-it small{color:#94A3B8;font-size:11.5px}.cs-ok{color:#16A34A}",
    ".cs-none{padding:18px;text-align:center;color:#64748B;font-size:14px}",
    "@media(max-width:640px){.cs-pop{left:8px!important;right:8px;width:auto;top:70px!important;max-height:calc(100vh - 90px)}}"
  ].join("\n");
  document.head.appendChild(css);
})();
