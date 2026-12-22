/* ============================================================================
   Life-flow guide inside every module + refreshed module look
   - A guide strip under the module tabs: why the service matters, a 5-step
     flow, nearby
     facilities from the state registry, and module highlights.
   - New features: Near you (location or district), Listen (read aloud),
     Share (WhatsApp / share sheet), Save to "My services", recently used
     services on the home page.
   - A refreshed look for all module dashboards (accent colours, pill tabs,
     card shadows, primary buttons).
   Data: window.LIFEFLOW (lifeflow.js). Facilities: window.MH_DIR (loaded on
   demand). Loaded after final.js.
   ========================================================================== */
(function () {
  "use strict";
  var LF = window.LIFEFLOW || {};
  var ROOTS = ["an-root", "cn-root", "ct-root", "fy-root", "gr-root", "hs-root", "hx-root", "lf-root", "mk-root", "op-root", "pg-root", "pv-root", "rc-root", "rx-root", "tz-root", "wk-root", "jb-root"];
  var PHONE = ["gs-root", "mj-root"];
  var TN = { phc: "PHC", sc: "Sub-centre", hwc: "Arogya Mandir", chc: "CHC", hosp: "Hospital", mc: "Medical college", clinic: "Clinic", dental: "Dental", lab: "Lab", img: "Imaging", dial: "Dialysis", pharm: "Pharmacy", ayush: "AYUSH", physio: "Physiotherapy", blood: "Blood centre", cath: "Cath lab" };
  var ANIMAL = /^(mvu|pashu|lsd|fmd|zoonotic|brucella|ppr|poultry|csf|ascad|animsurv|npdd|sdcfpo|gokul|nlm|ahidf|lcss|slaughter|pet)$/;
  var cur = null, near = { at: null, label: "", dist: "" };
  function es(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function store(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || "null"); localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } }
  function svc(k) { try { return SV.find(function (x) { return x.k === k; }); } catch (e) { return null; } }
  function sname(k) { var s = svc(k); if (!s) return k; try { return String(svName(s)).replace(/<[^>]*>/g, ""); } catch (e) { return s.n || k; } }
  function km(a, b, c, d) { var R = 6371, x = (c - a) * Math.PI / 180, y = (d - b) * Math.PI / 180, h = Math.sin(x / 2) * Math.sin(x / 2) + Math.cos(a * Math.PI / 180) * Math.cos(c * Math.PI / 180) * Math.sin(y / 2) * Math.sin(y / 2); return 2 * R * Math.asin(Math.sqrt(h)); }
  function ensureDir(cb) { if (window.MH_DIR) return cb(); if (ensureDir.busy) { ensureDir.q.push(cb); return; } ensureDir.busy = 1; ensureDir.q = [cb]; var s = document.createElement("script"); s.src = "data/mh_dir.js"; s.onload = function () { ensureDir.q.forEach(function (f) { f(); }); }; document.head.appendChild(s); }

  /* ---------- recently used & saved ---------- */
  function touch(k) { if (!LF[k]) return; var r = store("bh-recent") || []; r = [k].concat(r.filter(function (x) { return x !== k; })).slice(0, 8); store("bh-recent", r); }
  function favs() { return store("bh-fav") || []; }
  function toggleFav(k) { var f = favs(), i = f.indexOf(k); if (i >= 0) f.splice(i, 1); else f.unshift(k); store("bh-fav", f.slice(0, 16)); return i < 0; }

  /* ---------- guide markup ---------- */
  function guide(k) {
    var d = LF[k]; if (!d) return "";
    var steps = d[1].split(";").map(function (s) { var p = s.split(":"); return [p[0], p.slice(1).join(":").trim()]; });
    var open = store("bh-guide-open"); open = open === null ? true : open;
    var fav = favs().indexOf(k) >= 0;
    return '<div class="lg-head"><div class="lg-why"><span class="lg-eye">Why it matters</span><b>' + es(d[0]) + '</b></div><div class="lg-acts">' +
      '<button type="button" class="lg-chip" data-lg="near">📍 Near you</button><button type="button" class="lg-chip" data-lg="say">🔊 Listen</button><button type="button" class="lg-chip" data-lg="share">🔗 Share</button><button type="button" class="lg-chip' + (fav ? " on" : "") + '" data-lg="fav">' + (fav ? "★ Saved" : "☆ Save") + '</button><button type="button" class="lg-chip ghost" data-lg="tog">' + (open ? "Hide guide ▴" : "Show guide ▾") + "</button></div></div>" +
      (open ? '<ol class="lg-flow">' + steps.map(function (s, i) { return '<li><span class="lg-n">' + (i + 1) + "</span><b>" + es(s[0]) + "</b><small>" + es(s[1]) + "</small></li>"; }).join("") + "</ol>" +

      '<div class="lg-feat"><span class="lg-eye">Inside this module</span>' + d[7].split(";").map(function (h) { return '<span class="lg-tag">✓ ' + es(h) + "</span>"; }).join("") + "</div>" +
      '<div class="lg-near" id="lg-near">' + nearHTML(k) + "</div>" : "");
  }
  var nearCache = {};
  function nearHTML(k) { var ck = k + "|" + (near.at ? near.at.join() : "") + "|" + !!window.MH_DIR + "|" + near.dist; if (nearCache[ck]) return nearCache[ck]; var out = nearHTML0(k); nearCache[ck] = out; return out; }
  function nearHTML0(k) {
    var d = LF[k], types = (d && d[6]) ? d[6].split(",") : [];
    if (!types.length) return '<div class="lg-nh"><span class="lg-eye">Near you</span><span class="lg-mini">' + (ANIMAL.test(k) ? "For animal health, call the Mobile Veterinary Unit on 1962 — it comes to your village." : "This service works online from anywhere — no visit needed.") + "</span></div>";
    var head = '<div class="lg-nh"><span class="lg-eye">Near you · ' + types.map(function (t) { return TN[t] || t; }).join(", ") + '</span><span class="lg-nb"><button type="button" class="lg-chip" data-lg="gps">📍 Use my location</button><select class="lg-dist" data-lg="dist"><option value="">Choose district</option>' + (window.MH_DIR ? MH_DIR.districts.map(function (x) { return "<option" + (near.dist === x ? " selected" : "") + ">" + es(x) + "</option>"; }).join("") : "") + "</select></span></div>";
    if (!near.at) return head + '<div class="lg-mini">Share your location or pick a district to see the nearest ' + types.map(function (t) { return TN[t] || t; }).join(" / ") + ".</div>";
    if (!window.MH_DIR) return head + '<div class="lg-mini">Loading the facility registry…</div>';
    var J = MH_DIR, idx = types.map(function (t) { return J.tkeys.indexOf(t); }), L = [];
    for (var i = 0; i < J.fac.length; i++) { var f = J.fac[i]; if (!f[6] || idx.indexOf(f[1]) < 0) continue; var dk = km(near.at[0], near.at[1], +f[6], +f[7]); if (dk < 60) L.push([dk, f]); }
    L.sort(function (a, b) { return a[0] - b[0]; });
    return head + '<div class="lg-mini">Nearest to ' + es(near.label) + " · straight-line distance</div>" + (L.length ? '<div class="lg-list">' + L.slice(0, 6).map(function (x) { var f = x[1]; return '<div class="lg-fac"><span class="lg-ft">' + es(TN[J.tkeys[f[1]]] || "") + "</span><b>" + es(f[0]) + "</b><small>" + es([f[3], J.districts[f[2]]].filter(Boolean).join(", ")) + " · " + x[0].toFixed(1) + ' km</small><a target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=' + f[6] + "," + f[7] + '">Directions →</a></div>'; }).join("") + "</div>" : '<div class="lg-mini">No facility of this type within 60 km in the registry.</div>');
  }

  /* ---------- placing the strip ---------- */
  function activeRoot() { var all = ROOTS.concat(PHONE); for (var i = 0; i < all.length; i++) { var r = document.getElementById(all[i]); if (!r) continue; if (r.classList.contains("on") || (getComputedStyle(r).display !== "none" && r.getClientRects().length)) return r; } return null; }
  function keyFromRoot(r) {
    var ss = r.querySelectorAll("select"); for (var i = 0; i < ss.length; i++) { if (ss[i].closest(".lg-strip")) continue; if (ss[i].options.length > 1 && LF[ss[i].value] && ss[i].closest(".pg-sw, .cn-tabs, nav, header")) return ss[i].value; }
    return null;
  }
  function accent(r) { var h = r.querySelector("header, .cn-top, .jb-top"); if (!h) return; var c = getComputedStyle(h).backgroundColor; if (c && c !== "rgba(0, 0, 0, 0)") r.style.setProperty("--acc", c); }
  function place(r) {
    var k = keyFromRoot(r) || cur; if (!k || !LF[k]) return;
    if (k !== cur) { cur = k; touch(k); }
    accent(r);
    var strip = r.querySelector(".lg-strip");
    if (PHONE.indexOf(r.id) >= 0) { /* phone-style modules: floating guide button + drawer */
      if (!r.querySelector(".lg-fab")) { var b = document.createElement("button"); b.type = "button"; b.className = "lg-fab"; b.textContent = "✨ Guide"; b.setAttribute("data-lg", "drawer"); r.appendChild(b); }
      return;
    }
    var body = r.querySelector(".cn-body, .jb-body"); if (!body) return;
    strip = body.querySelector(":scope > .lg-strip");
    if (!strip) { strip = document.createElement("div"); strip.className = "lg-strip"; body.insertBefore(strip, body.firstChild); }
    if (strip.getAttribute("data-k") !== k) { strip.setAttribute("data-k", k); strip.innerHTML = guide(k); }
  }
  function refresh() { var r = activeRoot(); if (r) place(r); }
  function rerenderStrip() { var r = activeRoot(); if (!r) return; [].forEach.call(document.querySelectorAll(".lg-strip"), function (s) { s.removeAttribute("data-k"); if (s.classList.contains("lg-page")) s.innerHTML = guide(cur); }); var d = r.querySelector(".lg-drawer"); if (d) d.querySelector(".lg-dbody").innerHTML = guide(cur); place(r); }

  window.addEventListener("click", function (e) { var t = e.target.closest && e.target.closest('[data-a="svc-pick"]'); if (t && t.dataset.s) { cur = t.dataset.s; touch(cur); } }, true);
  document.addEventListener("change", function (e) {
    var t = e.target; if (t.getAttribute && t.getAttribute("data-lg") === "dist") { var d = t.value; if (!d) return; ensureDir(function () { var di = MH_DIR.districts.indexOf(d), s = [0, 0, 0]; MH_DIR.fac.forEach(function (f) { if (f[2] === di && f[6]) { s[0] += +f[6]; s[1] += +f[7]; s[2]++; } }); if (s[2]) { near.at = [s[0] / s[2], s[1] / s[2]]; near.label = d + " district"; near.dist = d; } var n = document.getElementById("lg-near"); if (n) n.innerHTML = nearHTML(cur); }); return; }
    if (t.tagName === "SELECT" && t.closest && t.closest('[id$="-root"]') && LF[t.value]) { cur = t.value; setTimeout(refresh, 30); }
  }, true);
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-lg]"); if (!b || b.tagName === "SELECT") return;
    e.preventDefault(); e.stopPropagation();
    var a = b.getAttribute("data-lg"), d = LF[cur]; if (!d) return;
    if (a === "tog") { var o = store("bh-guide-open"); store("bh-guide-open", o === null ? false : !o); return rerenderStrip(); }
    if (a === "near") { if (store("bh-guide-open") === false) store("bh-guide-open", true); rerenderStrip(); ensureDir(function () { var n = document.getElementById("lg-near"); if (n) { n.innerHTML = nearHTML(cur); n.scrollIntoView({ behavior: "smooth", block: "nearest" }); } }); return; }
    if (a === "gps") { if (!navigator.geolocation) return; b.textContent = "Locating…"; navigator.geolocation.getCurrentPosition(function (p) { near.at = [p.coords.latitude, p.coords.longitude]; near.label = "your location"; ensureDir(function () { var n = document.getElementById("lg-near"); if (n) n.innerHTML = nearHTML(cur); }); }, function () { b.textContent = "Location blocked — choose district"; }); return; }
    if (a === "say") { try { var u = new SpeechSynthesisUtterance(sname(cur) + ". " + d[0] + " " + d[1].split(";").map(function (s, i) { return "Step " + (i + 1) + ". " + s.replace(":", ". "); }).join(" ")); u.lang = "en-IN"; speechSynthesis.cancel(); speechSynthesis.speak(u); b.textContent = "🔊 Playing…"; u.onend = function () { b.textContent = "🔊 Listen"; }; } catch (x) {} return; }
    if (a === "share") { var txt = sname(cur) + " — " + d[0] + " (Bharat HIE Portal)"; if (navigator.share) { navigator.share({ title: sname(cur), text: txt }).catch(function () {}); } else { window.open("https://wa.me/?text=" + encodeURIComponent(txt), "_blank", "noopener"); } return; }
    if (a === "fav") { var on = toggleFav(cur); b.classList.toggle("on", on); b.textContent = on ? "★ Saved" : "☆ Save"; return; }
    if (a === "drawer") { var r = b.closest('[id$="-root"]'), dr = r.querySelector(".lg-drawer"); if (!dr) { dr = document.createElement("div"); dr.className = "lg-drawer"; dr.innerHTML = '<div class="lg-dhead"><b>' + es(sname(cur)) + '</b><button type="button" class="lg-chip ghost" data-lg="dclose">Close ✕</button></div><div class="lg-dbody"></div>'; r.appendChild(dr); } dr.querySelector(".lg-dbody").innerHTML = guide(cur); dr.classList.add("on"); return; }
    if (a === "dclose") { var dd = b.closest(".lg-drawer"); if (dd) dd.classList.remove("on"); return; }
  }, true);

  /* mental health & NMHP show their own page: add the guide on that page */
  function pageGuide() {
    if (typeof S === "undefined" || S.view !== "mod" || !LF[S.mod]) return;
    var head = document.querySelector("#app .sd-head, #app .md-head"); if (!head || head.parentElement.querySelector(".lg-strip")) return;
    if (document.querySelector('[id$="-root"].on')) return;
    cur = S.mod; var s = document.createElement("div"); s.className = "lg-strip lg-page"; s.setAttribute("data-k", cur); s.innerHTML = guide(cur); head.insertAdjacentElement("afterend", s); touch(cur);
  }

  /* home page: saved & recently used services */
  function homeRows() {
    var svcEl = document.getElementById("services"); if (!svcEl) return;
    var f = favs(), r = (store("bh-recent") || []).filter(function (k) { return f.indexOf(k) < 0; }).slice(0, 6), box = document.getElementById("lg-mine");
    if (!f.length && !r.length) { if (box) box.remove(); return; }
    var sig = f.join() + "|" + r.join(); if (box && box.getAttribute("data-sig") === sig) return;
    var chip = function (k) { return '<button type="button" class="lg-svc" data-a="svc-pick" data-s="' + k + '">' + es(sname(k)) + "</button>"; };
    var h = (f.length ? '<div><span class="lg-eye">⭐ My services</span>' + f.map(chip).join("") + "</div>" : "") + (r.length ? '<div><span class="lg-eye">🕘 Recently used</span>' + r.map(chip).join("") + "</div>" : "");
    if (!box) { box = document.createElement("section"); box.id = "lg-mine"; box.className = "lg-mine"; svcEl.parentElement.insertBefore(box, svcEl); }
    box.setAttribute("data-sig", sig); box.innerHTML = h;
  }

  var tm = null;
  new MutationObserver(function () { refresh(); clearTimeout(tm); tm = setTimeout(function () { pageGuide(); homeRows(); }, 80); }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });

  /* ---------- styles ---------- */
  var ids = ROOTS.map(function (x) { return "#" + x; });
  function sc(sel) { return ids.map(function (i) { return i + " " + sel; }).join(","); }
  var css = document.createElement("style");
  css.textContent = [
    /* refreshed module look */
    ids.map(function (i) { return i + " .cn-shell," + i + " .jb-shell"; }).join(",") + "{background:linear-gradient(180deg,#F5F7FB 0,#EEF2F8 100%)!important}",
    sc(".cn-top") + "{background-image:linear-gradient(120deg,rgba(255,255,255,.14),rgba(255,255,255,0) 60%)!important;box-shadow:0 6px 18px -10px rgba(15,23,42,.5)}",
    sc(".cn-tabs") + "{position:sticky;top:0;z-index:3;background:rgba(255,255,255,.92)!important;backdrop-filter:blur(6px);gap:6px!important;padding:8px 14px!important;border-bottom:1px solid #E3E9F2}",
    sc(".cn-tabs button") + "{border-radius:999px!important;padding:7px 14px!important;border:1px solid transparent!important;transition:background .15s}",
    sc(".cn-tabs button:hover") + "{background:#F3F4F6!important}",
    sc(".cn-tabs button.on") + "{background:#F3F4F6!important;color:var(--acc,#1F2937)!important;border:1px solid #E5E7EB!important;box-shadow:inset 0 -3px 0 var(--acc,#1F2937)!important}",
    sc(".cn-card") + "{border-radius:16px!important;border:1px solid #E6ECF4!important;box-shadow:0 1px 2px rgba(15,23,42,.04),0 10px 24px -16px rgba(15,23,42,.25)!important;transition:transform .15s,box-shadow .15s}",
    sc(".cn-card:hover") + "{transform:translateY(-1px);box-shadow:0 1px 2px rgba(15,23,42,.05),0 16px 30px -18px rgba(15,23,42,.3)!important}",
    sc(".cn-kpi") + "{border-radius:14px!important;border:1px solid #E6ECF4!important;border-top:4px solid var(--acc,#0E7490)!important;box-shadow:0 8px 20px -16px rgba(15,23,42,.3)}",
    sc(".cn-btn") + "{color:var(--acc,#1F2937)!important;border:1.5px solid var(--acc,#1F2937)!important;box-shadow:0 2px 0 var(--acc,#1F2937)!important}",
    sc(".cn-btn:hover") + "{transform:translateY(-1px)}",
    sc(".cn-due") + "{border-radius:14px!important;background:#fff!important;box-shadow:0 6px 16px -14px rgba(15,23,42,.35)}",
    sc(".cn-hero") + "{border-radius:20px!important;box-shadow:0 18px 40px -24px rgba(15,23,42,.6)}",
    /* guide strip */
    ".lg-strip{margin:14px 18px 4px;padding:14px 16px 12px;border-radius:18px;border:1px solid #E3E9F2;background:linear-gradient(135deg,color-mix(in srgb,var(--acc,#0E7490) 9%,#fff),#fff 72%);box-shadow:0 12px 28px -22px rgba(15,23,42,.45)}",
    ".lg-strip.lg-page{border:1px solid #E3E9F2;border-radius:18px;margin:12px 0 18px}",
    ".lg-head{display:flex;gap:12px;align-items:flex-start;justify-content:space-between;flex-wrap:wrap}.lg-why{display:flex;flex-direction:column;gap:2px;max-width:720px}.lg-why b{font-size:16px;color:#0F172A;line-height:1.35}",
    ".lg-eye{display:block;font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--acc,#0E7490);margin-bottom:4px}",
    ".lg-acts{display:flex;gap:6px;flex-wrap:wrap}.lg-chip{background:#fff!important;color:#0F172A!important;border:1px solid #D6DEE9!important;border-radius:999px!important;padding:6px 11px!important;font:600 12.5px inherit!important;font-family:inherit!important;cursor:pointer;box-shadow:none!important}.lg-chip:hover{border-color:var(--acc,#0E7490)!important}.lg-chip.on{background:#FEF3C7!important;border-color:#F59E0B!important}.lg-chip.ghost{color:#475569!important}",
    ".lg-flow{list-style:none;margin:12px 0 4px;padding:0;display:grid;grid-template-columns:repeat(5,1fr);gap:10px;counter-reset:none;position:relative}",
    ".lg-flow li{position:relative;background:#fff;border:1px solid #E3E9F2;border-radius:14px;padding:12px 12px 10px;display:flex;flex-direction:column;gap:3px;box-shadow:0 8px 18px -16px rgba(15,23,42,.4)}",
    ".lg-flow li:not(:last-child)::after{content:'';position:absolute;right:-11px;top:24px;width:12px;height:2px;background:var(--acc,#0E7490);opacity:.5}",
    ".lg-n{width:26px;height:26px;border-radius:50%;background:var(--acc,#0E7490);color:#fff;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:13px}",
    ".lg-flow b{font-size:14px;color:#0F172A}.lg-flow small{font-size:12.5px;color:#475569;line-height:1.4}",
    ".lg-who{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:10px 0}.lg-who>div{display:flex;gap:8px;background:#fff;border:1px solid #E3E9F2;border-radius:14px;padding:10px 12px}.lg-who i{font-style:normal;font-size:22px}.lg-who span{display:flex;flex-direction:column;font-size:12.5px;color:#334155;line-height:1.4}.lg-who b{font-size:13px;color:#0F172A}",
    ".lg-feat{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:6px 0}.lg-feat .lg-eye{width:100%}.lg-tag{background:#fff;border:1px solid #D1FAE5;color:#065F46;border-radius:999px;padding:4px 10px;font-size:12.5px;font-weight:600}",
    ".lg-near{margin-top:10px;background:#fff;border:1px solid #E3E9F2;border-radius:14px;padding:10px 12px}.lg-nh{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}.lg-nb{display:flex;gap:6px;flex-wrap:wrap}.lg-dist{border:1px solid #D6DEE9;border-radius:999px;padding:5px 10px;font-size:12.5px;background:#fff}",
    ".lg-mini{font-size:12.5px;color:#64748B;margin-top:4px}.lg-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:8px;margin-top:8px}",
    ".lg-fac{border:1px solid #E3E9F2;border-radius:12px;padding:9px 11px;display:flex;flex-direction:column;gap:2px;background:linear-gradient(180deg,#fff,#F8FAFC)}.lg-fac b{font-size:13.5px;color:#0F172A}.lg-fac small{color:#64748B;font-size:12px}.lg-fac a{font-size:12.5px;font-weight:700;color:var(--acc,#0E7490);text-decoration:none;margin-top:2px}.lg-ft{align-self:flex-start;font-size:10.5px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;color:#fff;background:var(--acc,#0E7490);border-radius:6px;padding:1px 6px}",
    ".lg-fab{position:absolute;right:16px;bottom:16px;z-index:5;background:#0E7490;color:#fff;border:0;border-radius:999px;padding:10px 16px;font-weight:700;box-shadow:0 10px 24px -10px rgba(14,116,144,.8);cursor:pointer}",
    ".lg-drawer{position:fixed;inset:auto 0 0 0;max-height:82vh;overflow:auto;background:#fff;border-radius:20px 20px 0 0;box-shadow:0 -20px 50px -20px rgba(15,23,42,.5);transform:translateY(105%);transition:transform .25s;z-index:100000;padding:0 16px 18px}.lg-drawer.on{transform:none}.lg-dhead{position:sticky;top:0;background:#fff;display:flex;justify-content:space-between;align-items:center;padding:14px 0 8px}.lg-drawer .lg-flow{grid-template-columns:1fr}.lg-drawer .lg-flow li::after{display:none}.lg-drawer .lg-who{grid-template-columns:1fr 1fr}",
    ".lg-mine{display:flex;flex-direction:column;gap:8px;padding:16px 0 4px}.lg-mine>div{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.lg-mine .lg-eye{width:100%;color:#1D4ED8}.lg-svc{background:#fff;border:1px solid #CFE0FF;color:#1E3A8A;border-radius:999px;padding:7px 14px;font-weight:700;font-size:13px;cursor:pointer;box-shadow:0 6px 14px -12px rgba(29,78,216,.8)}.lg-svc:hover{background:#EFF6FF}",
    "@media(max-width:900px){.lg-flow{grid-template-columns:1fr 1fr}.lg-flow li::after{display:none}.lg-who{grid-template-columns:1fr 1fr}}",
    "@media(max-width:560px){.lg-flow{grid-auto-flow:column;grid-template-columns:none;grid-auto-columns:78%;overflow-x:auto;scroll-snap-type:x mandatory;padding-bottom:4px}.lg-flow li{scroll-snap-align:start}.lg-who{grid-template-columns:1fr}.lg-strip{padding:12px}}"
  ].join("\n");
  document.head.appendChild(css);
})();
