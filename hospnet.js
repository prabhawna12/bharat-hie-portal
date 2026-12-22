/* ============================================================================
   Hospital loop: Ambulance (108) + Government hospitals + Blood banks.
   One store, so an ambulance pre-alert appears in the hospital's ER, a PHC
   referral (carenet.js) appears in the hospital's referral list, and a
   hospital's blood request lands in the blood bank's inbox.

   window.openAmbulance()  window.openHospital()  window.openBlood()
   Storage: localStorage "bh-hosp-v1" (this browser only). Demo data marked.
   Real emergencies: dial 108. Real blood stock: e-RaktKosh.
   ========================================================================== */
(function () {
  "use strict";
  if (window.__bhHosp) return; window.__bhHosp = 1;

  var KEY = "bh-hosp-v1";
  function load() { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch (e) { return {}; } }
  var DB;
  function init() { DB = load(); DB.reqs = DB.reqs || []; DB.fleet = DB.fleet || null; DB.adm = DB.adm || []; DB.opd = DB.opd || []; DB.beds = DB.beds || {}; DB.recv = DB.recv || {}; DB.banks = DB.banks || null; DB.breq = DB.breq || []; DB.donors = DB.donors || []; DB.camps = DB.camps || null; DB.gifts = DB.gifts || []; }
  init();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(DB)); } catch (e) {} }
  function care() { try { return JSON.parse(localStorage.getItem("bh-care-v1") || "{}"); } catch (e) { return {}; } }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function uid(p) { return (p || "x") + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); }
  function ymd(d) { var p = function (n) { return (n < 10 ? "0" : "") + n; }; return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()); }
  function today() { var d = new Date(); d.setHours(0, 0, 0, 0); return d; }
  function addDays(n, from) { var d = from ? new Date(from + "T00:00:00") : today(); d.setDate(d.getDate() + n); return ymd(d); }
  function fmt(s) { if (!s) return "—"; return new Date(s + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }); }
  function hm(t) { var d = new Date(t); return (d.getHours() < 10 ? "0" : "") + d.getHours() + ":" + (d.getMinutes() < 10 ? "0" : "") + d.getMinutes(); }
  function mins(a, b) { return Math.max(0, Math.round((b - a) / 60000)); }
  function short(id) { return String(id).slice(-5).toUpperCase(); }
  function km(a, b, c, d) { var R = 6371, x = (c - a) * Math.PI / 180, y = (d - b) * Math.PI / 180, h = Math.sin(x / 2) * Math.sin(x / 2) + Math.cos(a * Math.PI / 180) * Math.cos(c * Math.PI / 180) * Math.sin(y / 2) * Math.sin(y / 2); return 2 * R * Math.asin(Math.sqrt(h)); }
  function loadScript(src) { return new Promise(function (ok) { var s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = ok; document.head.appendChild(s); }); }
  function ensureMH() { return window.MH_DIR ? Promise.resolve() : loadScript("data/mh_dir.js"); }

  /* ------------------------------ reference ------------------------------- */
  var ETYPE = [
    ["labour", "🤰 Labour / pregnancy problem", "Keep her lying on her left side, warm and calm. Bring the MCP card and a clean cloth for the baby. If the baby is born, dry and wrap it, keep it skin-to-skin with the mother, and do not cut the cord with an unclean blade."],
    ["accident", "🚗 Road accident / injury", "Do not move the neck or back if there may be a spine injury. Press firmly on bleeding with a clean cloth. Do not give food or water. Keep onlookers away and the person warm."],
    ["heart", "💔 Chest pain / heart attack", "Make the person sit or half-lie, loosen tight clothes, keep them calm and still. Do not let them walk. Do not give food. Give a medicine only if a doctor on the phone tells you."],
    ["breath", "😮‍💨 Breathing difficulty", "Sit the person upright, loosen clothes, open windows. If they use an inhaler, help them use it. Do not let them lie flat."],
    ["uncon", "😵 Unconscious / fits", "Turn the person on their side (recovery position) and check breathing. During fits, do not hold them down or put anything in the mouth; move hard objects away and note the time."],
    ["stroke", "🧠 Stroke signs (face, arm, speech)", "Note the time the signs started — treatment depends on it. Lay the person on their side with the head slightly raised. Nothing by mouth."],
    ["snake", "🐍 Snake / dog bite", "Snake: keep the person calm and still, keep the bitten limb still and below heart level, remove rings and tight things. Do not cut, suck, apply ice or tie a tight band. Dog: wash the wound with soap and running water for 15 minutes."],
    ["burn", "🔥 Burns", "Cool the burn under clean running water for 20 minutes. Do not apply toothpaste, ghee, oil or ice. Remove rings and loose clothing that is not stuck. Cover with a clean, dry cloth."],
    ["poison", "☠️ Poisoning / pesticide", "Do not make the person vomit. Remove contaminated clothes and wash the skin with water. Keep the bottle or packet to show the doctor."],
    ["child", "👶 Very sick child / newborn", "Keep the child warm (skin-to-skin for a baby). Continue breastfeeding if the baby can suck. Note when the problem started."]
  ];
  var DEPTS = ["General Medicine", "General Surgery", "Paediatrics", "Obstetrics & Gynaecology", "Orthopaedics", "Eye", "ENT", "Dental", "Skin", "Psychiatry", "TB & Chest", "NCD clinic"];
  var WARDS = [["male", "General ward (male)", 40], ["female", "General ward (female)", 40], ["mat", "Maternity", 30], ["paed", "Paediatrics / SNCU", 20], ["icu", "ICU / HDU", 8], ["iso", "Isolation", 6]];
  var GROUPS = ["A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-"];
  var COMP = [["wb", "Whole blood"], ["prbc", "Packed red cells"], ["plt", "Platelets"], ["ffp", "Fresh frozen plasma"]];

  /* --------------------------- hospitals list ----------------------------- */
  function govHospitals() {
    var j = window.MH_DIR, out = [];
    if (j) { var keep = { hosp: 1, mc: 1, chc: 1 }; j.fac.forEach(function (f, i) { var t = j.tkeys[f[1]]; if (keep[t] && f[8] === 0) out.push({ id: "g" + i, name: f[0], t: t === "mc" ? "Medical college hospital" : t === "chc" ? "CHC / rural hospital" : "Government hospital", d: j.districts[f[2]] || "", addr: f[4] || "", pin: f[5] || "", lat: f[6], lon: f[7], ph: f[11] || "", cath: false }); });
      j.fac.forEach(function (f, i) { if (j.tkeys[f[1]] === "cath") out.push({ id: "c" + i, name: f[0], t: "Hospital with cath lab (heart)", d: j.districts[f[2]] || "", addr: f[4] || "", pin: f[5] || "", lat: f[6], lon: f[7], ph: f[11] || "", cath: true, priv: f[8] !== 0 }); }); }
    return out;
  }
  function mapLink(p) { return p.lat != null ? "https://www.google.com/maps/dir/?api=1&destination=" + p.lat + "," + p.lon : "https://www.google.com/maps/search/" + encodeURIComponent(p.name + " " + p.d); }
  function demoHosp() { return { id: "demo-h", name: "Sub-District Hospital, Baramati", t: "Government hospital", d: "Pune", addr: "Baramati", demo: 1 }; }

  /* ------------------------------ UI shell -------------------------------- */
  var S = { mod: "amb", tab: "", q: "", d: "", n: 24 };
  var MODS = {
    amb: ["Ambulance (108)", "Emergency help, first aid and live tracking", [["sos", "🚨 Emergency help"], ["track", "📍 My request"], ["ops", "🚑 Control room"]], "#B91C1C"],
    hosp: ["Government hospitals", "Free treatment, OPD token, beds and discharge", [["find", "🏥 Find a hospital"], ["opd", "🎟️ OPD token"], ["stay", "🛏️ My admission"], ["hd", "🏨 Hospital dashboard"]], "#1E40AF"],
    blood: ["Blood banks", "Find blood, request it, donate", [["find", "🩸 Find blood"], ["donate", "❤️ Donate blood"], ["bb", "🏦 Blood bank dashboard"]], "#9F1239"]
  };
  function root() {
    var r = document.getElementById("hs-root");
    if (!r) { r = document.createElement("div"); r.id = "hs-root"; r.innerHTML = '<div class="cn-shell" role="dialog"><header class="cn-top hs-top"><button class="cn-x0" data-h="close">←</button><div class="cn-top-t"><b></b><span></span></div><button class="cn-x0" data-h="close">✕</button></header><nav class="cn-tabs"></nav><div class="cn-body"></div></div>'; document.body.appendChild(r); r.addEventListener("click", onClick); r.addEventListener("change", onChange); r.addEventListener("input", onInput); }
    return r;
  }
  function render() {
    var r = root(), m = MODS[S.mod];
    r.querySelector(".hs-top").style.setProperty("background", m[3], "important");
    r.querySelector(".cn-top-t b").textContent = m[0]; r.querySelector(".cn-top-t span").textContent = m[1];
    r.querySelector(".cn-tabs").innerHTML = m[2].map(function (t) { return '<button class="' + (S.tab === t[0] ? "on" : "") + '" data-h="tab" data-v="' + t[0] + '">' + t[1] + "</button>"; }).join("");
    var h = "";
    if (S.mod === "amb") h = S.tab === "sos" ? vSos() : S.tab === "track" ? vTrack() : vOps();
    if (S.mod === "hosp") h = S.tab === "find" ? vFind() : S.tab === "opd" ? vOpd() : S.tab === "stay" ? vStay() : (S.disch ? vDisch() : vHosp());
    if (S.mod === "blood") h = S.tab === "find" ? vBFind() : S.tab === "donate" ? vDonate() : vBank();
    r.querySelector(".cn-body").innerHTML = '<div class="cn-in">' + h + "</div>";
  }
  function top() { var b = document.querySelector("#hs-root .cn-body"); if (b) b.scrollTop = 0; }
  function toast(t) { [].forEach.call(document.querySelectorAll("#hs-root .cn-toast"), function (x) { x.remove(); }); var d = document.createElement("div"); d.className = "cn-toast"; d.textContent = t; root().appendChild(d); setTimeout(function () { d.remove(); }, 2800); }
  function card(h, c) { return '<div class="cn-card ' + (c || "") + '">' + h + "</div>"; }
  function kpi(n, t, c) { return '<div class="cn-kpi ' + (c || "") + '"><b>' + n + "</b><span>" + t + "</span></div>"; }
  function pill(t, c) { return '<span class="cn-pill ' + (c || "") + '">' + esc(t) + "</span>"; }
  function val(id) { var e = document.getElementById(id); return e ? (e.type === "checkbox" ? e.checked : String(e.value).trim()) : ""; }
  function printHTML(h) { var p = document.getElementById("hs-print") || document.body.appendChild(Object.assign(document.createElement("div"), { id: "hs-print" })); p.innerHTML = h; document.documentElement.classList.add("hs-printing"); setTimeout(function () { try { window.print(); } catch (e) {} document.documentElement.classList.remove("hs-printing"); }, 50); }

  /* ============================== AMBULANCE =============================== */
  var AST = ["Waiting for ambulance", "Ambulance assigned", "On the way", "Reached patient", "Going to hospital", "Handed over at hospital"];
  function prio(r) { return (r.notBreathing || !r.conscious || r.bleeding || ["heart", "stroke", "uncon", "labour"].indexOf(r.type) >= 0) ? 1 : 2; }
  function vSos() {
    var d = S.sd || (S.sd = { type: "", lat: null, lon: null, place: "", district: "", name: "", age: "", mobile: "", conscious: true, notBreathing: false, bleeding: false });
    var et = ETYPE.filter(function (e) { return e[0] === d.type; })[0];
    var near = "";
    if (d.type && window.MH_DIR) {
      var hs = govHospitals().filter(function (h) { return d.type === "heart" ? h.cath || h.t !== "CHC / rural hospital" : d.type === "labour" ? h.t !== "Hospital with cath lab (heart)" : !h.cath; });
      if (d.lat != null) hs = hs.filter(function (h) { return h.lat != null; }).map(function (h) { h.km = km(d.lat, d.lon, h.lat, h.lon); return h; }).sort(function (a, b) { return a.km - b.km; });
      else if (d.district) hs = hs.filter(function (h) { return h.d.toLowerCase().indexOf(d.district.toLowerCase()) >= 0; });
      else hs = [];
      near = hs.length ? '<div class="cn-sub">Nearest suitable government hospitals' + (d.type === "heart" ? " (cath-lab hospitals listed for heart attacks)" : d.type === "labour" ? " (24x7 delivery: CHC / district hospital)" : "") + '</div><div class="cn-plist">' + hs.slice(0, 3).map(function (h) { return '<div class="cn-fac"><div class="cn-fac-ic">🏥</div><div class="cn-fac-b"><b>' + esc(h.name) + '</b><div class="cn-mini">' + esc(h.t) + (h.priv ? " · private" : "") + " · " + esc(h.d) + (h.km != null ? " · " + h.km.toFixed(1) + " km" : "") + '</div><div class="cn-acts"><a class="cn-ghost sm" href="' + mapLink(h) + '" target="_blank" rel="noopener">Directions</a>' + (h.ph ? '<a class="cn-ghost sm" href="tel:' + esc(String(h.ph).replace(/[^\d+]/g, "")) + '">📞 ' + esc(h.ph) + "</a>" : "") + "</div></div></div>"; }).join("") + "</div>" : "";
    }
    return '<div class="hs-sos"><a class="hs-big" href="tel:108">📞 Call 108 now</a><div><b>Emergency? Call first, then use this page.</b><div class="cn-mini">108 is free, 24x7, from any phone. Many states also run <b>102</b> for free transport of pregnant women and sick infants. Police 112.</div></div></div>' +
      '<h2 class="cn-h2">What is the emergency?</h2><div class="cn-chips wrap">' + ETYPE.map(function (e) { return '<button class="cn-chip' + (d.type === e[0] ? " on" : "") + '" data-h="etype" data-v="' + e[0] + '">' + e[1] + "</button>"; }).join("") + "</div>" +
      (et ? '<div class="cn-alert amber"><b>Do this now:</b> ' + esc(et[2]) + "</div>" : "") +
      card('<div class="cn-sub" style="margin-top:0">Quick questions</div><div class="cn-checks"><label class="cn-chk"><input type="checkbox" id="sq-c"' + (d.conscious ? " checked" : "") + '> Person is awake and answers</label><label class="cn-chk"><input type="checkbox" id="sq-b"' + (d.notBreathing ? " checked" : "") + '> Not breathing normally</label><label class="cn-chk"><input type="checkbox" id="sq-bl"' + (d.bleeding ? " checked" : "") + '> Heavy bleeding</label></div>' +
        '<div class="cn-sub">Where?</div><div class="cn-acts"><button class="cn-ghost" data-h="geo">📍 Use my location</button>' + (d.lat != null ? pill("Location found: " + d.lat.toFixed(4) + ", " + d.lon.toFixed(4), "green") : "") + '</div><div class="cn-row2"><label>Village / landmark<input data-sd="place" value="' + esc(d.place) + '" placeholder="e.g. Supe bus stand, near temple"></label><label>District<input data-sd="district" value="' + esc(d.district) + '" placeholder="e.g. Pune"></label><label>Patient name<input data-sd="name" value="' + esc(d.name) + '"></label><label>Age<input data-sd="age" type="number" value="' + esc(d.age) + '"></label><label>Your mobile<input data-sd="mobile" type="tel" value="' + esc(d.mobile) + '"></label></div><button class="cn-btn" data-h="sosgo">🚑 Request ambulance</button><div class="cn-mini">On the live system this request goes to the 108 control room with your location. It appears in the control-room tab.</div>') + near;
  }
  function vTrack() {
    var mine = DB.reqs.filter(function (r) { return r.me; }).slice().reverse();
    if (!mine.length) return '<div class="cn-empty">No ambulance request yet.</div>';
    return mine.map(function (r) {
      var k = AST.indexOf(r.status), et = ETYPE.filter(function (e) { return e[0] === r.type; })[0] || ["", "Emergency", ""], eta = r.eta && k < 3 ? Math.max(0, Math.round((r.eta - Date.now()) / 60000)) : null;
      return card('<div class="cn-row"><div><b>' + esc(et[1]) + "</b> · " + esc(r.name || "Patient") + '<div class="cn-mini">Request ' + short(r.id) + " · " + hm(r.t0) + " · " + esc([r.place, r.district].filter(Boolean).join(", ")) + "</div></div>" + pill(r.status, k >= 5 ? "green" : k >= 1 ? "blue" : "red") + "</div>" +
        '<div class="rx-track">' + AST.map(function (s, i) { return '<span class="' + (i <= k ? "on" : "") + '">' + s + "</span>"; }).join("") + "</div>" +
        (r.veh ? '<div class="cn-mini">🚑 ' + esc(r.veh.no) + " (" + esc(r.veh.type) + ") · EMT " + esc(r.veh.emt) + " · 📞 " + esc(r.veh.ph) + (eta != null ? " · arriving in about <b>" + eta + " min</b>" : "") + "</div>" : '<div class="cn-mini">The control room is assigning the nearest free ambulance.</div>') +
        (r.dest ? '<div class="cn-mini">🏥 Going to: <b>' + esc(r.dest.name) + "</b> — the hospital has been alerted.</div>" : "") + '<div class="cn-alert amber">' + esc(et[2]) + "</div>", "rx-c");
    }).join("");
  }
  function demoFleet() { return [["MH-12 AB 1081", "ALS (advanced)", "Baramati SDH", "R. Kale"], ["MH-12 AB 1082", "BLS (basic)", "Supe PHC", "S. Gaikwad"], ["MH-12 AB 1083", "BLS (basic)", "Indapur RH", "P. More"], ["MH-12 AB 1084", "ALS (advanced)", "Daund SDH", "A. Shaikh"], ["MH-12 AB 1085", "BLS (basic)", "Jejuri PHC", "V. Jadhav"], ["MH-12 AB 1086", "102 (mother & child)", "Baramati SDH", "K. Bhosale"]].map(function (v, i) { return { id: "v" + i, no: v[0], type: v[1], base: v[2], emt: v[3], ph: "9xxxxxx2" + (10 + i), free: true, demo: 1 }; }); }
  function vOps() {
    if (!DB.fleet) return '<section class="cn-hero hs-hero"><div><div class="cn-eye">108 control room</div><h2>Every call, every ambulance, every minute</h2><p>See incoming requests by priority, assign the nearest free ambulance, follow it to the patient and the hospital, and pre-alert the hospital\'s emergency room.</p></div></section><button class="cn-btn" data-h="opsdemo">Open the control room (6 ambulances)</button>';
    var open = DB.reqs.filter(function (r) { return AST.indexOf(r.status) < 5; }).sort(function (a, b) { return prio(a) - prio(b) || a.t0 - b.t0; });
    var done = DB.reqs.filter(function (r) { return r.tReach; }), avg = done.length ? Math.round(done.reduce(function (s, r) { return s + mins(r.t0, r.tReach); }, 0) / done.length) : "—";
    var hs = window.MH_DIR ? govHospitals().filter(function (h) { return /Pune/.test(h.d) && !h.cath; }).slice(0, 12) : [];
    hs.unshift(DB.myHospital || demoHosp());
    return '<div class="cn-kpis">' + kpi(open.length, "Open calls", open.length ? "bad" : "") + kpi(open.filter(function (r) { return prio(r) === 1; }).length, "Priority 1") + kpi(DB.fleet.filter(function (v) { return v.free; }).length + " / " + DB.fleet.length, "Ambulances free") + kpi(avg, "Avg minutes to reach") + kpi(DB.reqs.filter(function (r) { return r.status === AST[5]; }).length, "Handed over") + "</div>" +
      '<h2 class="cn-h2">Calls</h2>' + (open.length ? open.map(function (r) {
        var et = ETYPE.filter(function (e) { return e[0] === r.type; })[0] || ["", "Emergency"], k = AST.indexOf(r.status);
        return card('<div class="cn-row"><div>' + pill(prio(r) === 1 ? "P1" : "P2", prio(r) === 1 ? "red" : "amber") + " <b>" + esc(et[1]) + "</b> · " + esc(r.name || "Patient") + (r.age ? ", " + esc(r.age) : "") + '<div class="cn-mini">' + hm(r.t0) + " · " + esc([r.place, r.district].filter(Boolean).join(", ")) + (r.lat != null ? " · GPS " + r.lat.toFixed(3) + "," + r.lon.toFixed(3) : "") + " · 📞 " + esc(r.mobile || "—") + " · " + (r.conscious ? "awake" : "NOT awake") + (r.notBreathing ? " · NOT breathing normally" : "") + (r.bleeding ? " · heavy bleeding" : "") + "</div></div>" + pill(r.status, k >= 1 ? "blue" : "red") + "</div>" +
          (k === 0 ? '<div class="cn-acts"><select id="fv-' + r.id + '">' + DB.fleet.filter(function (v) { return v.free; }).map(function (v) { return '<option value="' + v.id + '">' + esc(v.no + " · " + v.type + " · " + v.base) + "</option>"; }).join("") + '</select><button class="cn-btn sm" data-h="assign" data-id="' + r.id + '">Assign</button></div>' :
            '<div class="cn-mini">🚑 ' + esc(r.veh.no) + " · " + esc(r.veh.type) + (r.dest ? " · 🏥 " + esc(r.dest.name) : "") + '</div><div class="cn-acts">' + (k < 4 ? '<button class="cn-btn sm" data-h="astep" data-id="' + r.id + '">→ ' + AST[k + 1] + "</button>" : "") + (!r.dest ? '<select id="fd-' + r.id + '">' + hs.map(function (h) { return '<option value="' + h.id + '">' + esc(h.name) + "</option>"; }).join("") + '</select><button class="cn-ghost sm" data-h="dest" data-id="' + r.id + '">Choose hospital & pre-alert ER</button>' : "") + (k === 4 ? '<button class="cn-btn sm" data-h="astep" data-id="' + r.id + '">✓ Handed over</button>' : "") + "</div>"), prio(r) === 1 ? "hs-p1" : "");
      }).join("") : '<div class="cn-empty">No open calls.</div>') +
      '<h2 class="cn-h2">Fleet</h2><div class="cn-tbl"><table><tr><th>Vehicle</th><th>Type</th><th>Base</th><th>EMT</th><th>Status</th></tr>' + DB.fleet.map(function (v) { return "<tr><td><b>" + esc(v.no) + "</b></td><td>" + esc(v.type) + "</td><td>" + esc(v.base) + "</td><td>" + esc(v.emt) + "</td><td>" + pill(v.free ? "Free" : "On call", v.free ? "green" : "amber") + "</td></tr>"; }).join("") + "</table></div>";
  }

  /* =========================== GOVT HOSPITALS ============================= */
  function vFind() {
    if (!window.MH_DIR) { if (!S._mh) { S._mh = 1; ensureMH().then(render); } return '<div class="cn-mini">Loading hospitals…</div>'; }
    var all = govHospitals().filter(function (h) { return !h.priv; }), q = S.q.toLowerCase(), list = all.filter(function (h) { return (!S.d || h.d === S.d) && (!q || (h.name + " " + h.addr + " " + h.pin).toLowerCase().indexOf(q) >= 0); });
    var ds = {}; all.forEach(function (h) { if (h.d) ds[h.d] = 1; });
    return '<section class="cn-hero hs-hero2"><div><div class="cn-eye">Government hospitals</div><h2>Free treatment at government hospitals</h2><p>Consultation, medicines and tests are free at public hospitals. Pregnant women and sick infants get completely free delivery and care, including transport and blood (JSSK). Eligible families get cashless treatment under PM-JAY.</p></div></section>' +
      (DB.myHosp ? card('<div class="cn-row"><div><div class="cn-eye dark">My hospital</div><b>' + esc(DB.myHosp.name) + '</b><div class="cn-mini">' + esc(DB.myHosp.t) + " · " + esc(DB.myHosp.d) + '</div></div><div class="cn-acts"><button class="cn-btn sm" data-h="tab" data-v="opd">🎟️ OPD token</button><a class="cn-ghost sm" href="' + mapLink(DB.myHosp) + '" target="_blank" rel="noopener">Directions</a></div></div>') : "") +
      '<div class="cn-filters"><select data-h="fd"><option value="">All districts</option>' + Object.keys(ds).sort().map(function (d) { return "<option" + (S.d === d ? " selected" : "") + ">" + esc(d) + "</option>"; }).join("") + '</select><input class="cn-in-q" data-h="fq" value="' + esc(S.q) + '" placeholder="Hospital name, town or PIN"></div><div class="cn-mini">' + list.length.toLocaleString("en-IN") + " government hospitals, medical colleges and CHCs (government facility registry, Maharashtra).</div>" +
      '<div class="cn-list">' + list.slice(0, S.n).map(function (h) { return '<div class="cn-fac"><div class="cn-fac-ic">🏥</div><div class="cn-fac-b"><b>' + esc(h.name) + '</b><div class="cn-mini">' + esc(h.t) + '</div><div class="cn-mini">📍 ' + esc([h.addr, h.d, h.pin].filter(Boolean).join(", ")) + '</div><div class="cn-acts"><a class="cn-ghost sm" href="' + mapLink(h) + '" target="_blank" rel="noopener">Directions</a>' + (h.ph ? '<a class="cn-ghost sm" href="tel:' + esc(String(h.ph).replace(/[^\d+]/g, "")) + '">📞 ' + esc(h.ph) + "</a>" : "") + (DB.myHosp && DB.myHosp.id === h.id ? pill("✓ My hospital", "green") : '<button class="cn-ghost sm" data-h="hpick" data-id="' + h.id + '">Choose</button>') + "</div></div></div>"; }).join("") + "</div>" + (list.length > S.n ? '<button class="cn-ghost" data-h="more">Show more</button>' : "");
  }
  function vOpd() {
    var H = DB.myHosp || demoHosp(), T = ymd(today()), mine = DB.opd.filter(function (o) { return o.me && o.date >= T; });
    return '<h2 class="cn-h2">OPD token — ' + esc(H.name) + "</h2>" + (DB.myHosp ? "" : '<div class="cn-mini">Using a ready-made hospital profile. <a data-h="tab" data-v="find" style="cursor:pointer;text-decoration:underline">Choose your hospital</a>.</div>') +
      mine.map(function (o) { var before = DB.opd.filter(function (x) { return x.hid === o.hid && x.date === o.date && x.dept === o.dept && x.no < o.no && !x.seen; }).length; return card('<div class="cn-tok"><div class="cn-tok-n">' + esc(o.dept.slice(0, 3).toUpperCase()) + "-" + o.no + "</div><div><b>" + esc(o.name) + "</b> · " + esc(o.dept) + " · " + fmt(o.date) + '<div class="cn-mini">' + (o.seen ? "Seen ✓" : o.date === T ? before + " patients before you in this department" : "Come by 9:00 AM") + "</div></div></div>"); }).join("") +
      card('<div class="cn-sub" style="margin-top:0">Department</div><div class="cn-chips wrap">' + DEPTS.map(function (d) { return '<button class="cn-chip' + (S.dept === d ? " on" : "") + '" data-h="dept" data-v="' + d + '">' + d + "</button>"; }).join("") + '</div><div class="cn-row2"><label>Patient name<input id="op-n"></label><label>Age<input id="op-a" type="number"></label><label>Mobile<input id="op-m" type="tel"></label><label>Day<select id="op-d"><option value="0">Today</option><option value="1">Tomorrow</option></select></label></div><button class="cn-btn" data-h="opdgo">Get token</button><div class="cn-mini">Bring ABHA card or any ID, old prescriptions and reports. Pregnant women: bring the MCP card. Registration and consultation are free.</div>');
  }
  function vStay() {
    var mine = DB.adm.filter(function (a) { return a.me || (S.lookup && a.mobile === S.lookup); });
    return '<h2 class="cn-h2">My admission</h2>' + card('<div class="cn-row2"><label>Patient\'s mobile number<input id="st-m" type="tel" value="' + esc(S.lookup || "") + '"></label></div><button class="cn-ghost" data-h="lookup">Find my admission</button>') +
      (mine.length ? mine.slice().reverse().map(function (a) { return card('<div class="cn-row"><div><b>' + esc(a.name) + "</b>, " + esc(a.age) + " · " + esc(a.hname) + '<div class="cn-mini">Admitted ' + fmt(a.date) + " · " + esc(WARDS.filter(function (w) { return w[0] === a.ward; })[0][1]) + " · Bed " + esc(a.bed) + (a.scheme ? " · " + esc(a.scheme) : "") + "</div></div>" + pill(a.status, a.status === "Discharged" ? "green" : "blue") + "</div>" + (a.ds ? '<div class="cn-acts"><button class="cn-btn sm" data-h="dsview" data-id="' + a.id + '">📄 Discharge summary</button></div>' : '<div class="cn-mini">Visiting hours and the ward phone are at the ward counter. Ask the nurse for the daily update.</div>'), "rx-c"); }).join("") : '<div class="cn-empty">No admission found for this number.</div>');
  }
  function dsHTML(a) { return '<div class="jb-paper rx-paper"><div class="cn-row"><b style="font-size:17px">' + esc(a.hname) + '</b><span class="cn-mini">Discharge summary · ' + fmt(a.ds.date) + "</span></div><hr><div><b>Patient:</b> " + esc(a.name) + ", " + esc(a.age) + " · 📞 " + esc(a.mobile) + "</div><div><b>Admitted:</b> " + fmt(a.date) + " · " + esc(a.src) + " · Bed " + esc(a.bed) + "</div><div><b>Final diagnosis:</b> " + esc(a.ds.dx) + "</div><div><b>Treatment given:</b> " + esc(a.ds.tx) + "</div><div><b>Medicines to continue:</b> " + esc(a.ds.meds || "—") + "</div><div><b>Advice:</b> " + esc(a.ds.adv || "—") + "</div><div><b>Follow-up:</b> " + (a.ds.fu ? fmt(a.ds.fu) + " at " + esc(a.ds.fuAt) : "—") + '</div>' + (a.scheme ? "<div><b>Scheme:</b> " + esc(a.scheme) + " — no payment taken</div>" : "") + '<div class="cn-mini" style="margin-top:8px">Return at once or call 108 if danger signs appear.</div></div>'; }
  function vHosp() {
    var H = DB.hospMe;
    if (!H) return '<section class="cn-hero hs-hero2"><div><div class="cn-eye">For hospitals</div><h2>Emergency, beds, referrals and discharge in one place</h2><p>See ambulances on the way with the patient\'s condition, referrals sent by PHCs, the live bed board, admissions and discharge summaries that reach the patient\'s phone. Send blood requests straight to the blood bank.</p></div></section>' + card('<b>Register your hospital</b><div class="cn-row2"><label>Hospital name<input id="rh-n" value="' + esc(DB.myHosp ? DB.myHosp.name : "") + '"></label><label>District<input id="rh-d" value="' + esc(DB.myHosp ? DB.myHosp.d : "") + '"></label><label>HFR ID<input id="rh-h"></label></div><div class="cn-acts"><button class="cn-btn" data-h="hreg">Register</button><button class="cn-ghost" data-h="hdemo">Try a ready-made hospital</button></div>');
    var beds = DB.beds[H.id] || (DB.beds[H.id] = WARDS.reduce(function (o, w, i) { o[w[0]] = { tot: w[2], occ: Math.round(w[2] * [0.8, 0.7, 0.6, 0.5, 0.75, 0.3][i]) }; return o; }, {}));
    var T = ymd(today()), inc = DB.reqs.filter(function (r) { return r.dest && r.dest.id === H.id && AST.indexOf(r.status) < 5 && !r.received; }), ip = DB.adm.filter(function (a) { return a.hid === H.id && a.status === "Admitted"; });
    var cr = care(), refs = (cr.tokens || []).filter(function (t) { return t.outcome && /Referred to CHC|Admitted/.test(t.outcome) && t.status === "Seen"; });
    var free = function (w) { return beds[w].tot - beds[w].occ; }, freeAll = WARDS.reduce(function (s, w) { return s + free(w[0]); }, 0);
    var opdT = DB.opd.filter(function (o) { return o.hid === H.id && o.date === T; }), brq = DB.breq.filter(function (b) { return b.hid === H.id && b.status !== "Issued"; });
    return '<div class="cn-row"><div><div class="cn-eye dark">Hospital dashboard</div><h2 class="cn-h2 m0">' + esc(H.name) + '</h2><div class="cn-mini">' + esc(H.d || "") + (H.demo ? "" : "") + '</div></div><button class="cn-ghost" data-h="hout">Sign out</button></div>' +
      '<div class="cn-kpis">' + kpi(inc.length, "Ambulances coming", inc.length ? "bad" : "") + kpi(freeAll, "Beds free") + kpi(free("icu"), "ICU beds free", free("icu") < 2 ? "warn" : "") + kpi(ip.length, "Inpatients (portal)") + kpi(opdT.length, "OPD tokens today") + kpi(refs.filter(function (r) { return !DB.recv[r.id]; }).length, "PHC referrals") + kpi(brq.length, "Blood requests open") + "</div>" +
      '<h2 class="cn-h2">Emergency — ambulances on the way</h2>' + (inc.length ? '<div class="cn-tbl"><table><tr><th>Patient</th><th>Emergency</th><th>Condition</th><th>Ambulance</th><th></th></tr>' + inc.map(function (r) { var et = ETYPE.filter(function (e) { return e[0] === r.type; })[0] || ["", "Emergency"]; return '<tr class="cn-urg"><td><b>' + esc(r.name || "Patient") + "</b>, " + esc(r.age || "") + "</td><td>" + esc(et[1]) + "</td><td>" + (r.conscious ? "Awake" : "<b>Not awake</b>") + (r.notBreathing ? ", <b>breathing problem</b>" : "") + (r.bleeding ? ", <b>bleeding</b>" : "") + "</td><td>" + esc(r.veh.no) + "<br><small>" + esc(r.status) + '</small></td><td><button class="cn-btn sm" data-h="erin" data-id="' + r.id + '">Received in ER → admit</button></td></tr>'; }).join("") + "</table></div>" : '<div class="cn-empty">No ambulance is bringing a patient here right now.</div>') +
      '<h2 class="cn-h2">Referrals from PHCs</h2>' + (refs.length ? '<div class="cn-tbl"><table><tr><th>Patient</th><th>Referred because</th><th>From</th><th></th></tr>' + refs.map(function (r) { return "<tr><td><b>" + esc(r.name) + "</b></td><td>" + esc(r.reason) + (r.note ? "<br><small>" + esc(r.note) + "</small>" : "") + "<br><small>" + esc(r.outcome) + "</small></td><td>" + esc((r.ref ? "ASHA → " : "") + "PHC, " + fmt(r.date)) + "</td><td>" + (DB.recv[r.id] ? pill("Received", "green") : '<button class="cn-ghost sm" data-h="recv" data-id="' + r.id + '">Mark received</button>') + "</td></tr>"; }).join("") + "</table></div>" : '<div class="cn-empty">PHC referrals (from the Arogya Mandir module) appear here.</div>') +
      '<h2 class="cn-h2">Bed board</h2><div class="hs-beds">' + WARDS.map(function (w) { var b = beds[w[0]], f = b.tot - b.occ; return '<div class="hs-bed ' + (f <= 0 ? "full" : f <= 2 ? "low" : "") + '"><b>' + esc(w[1]) + '</b><div class="hs-bar"><i style="width:' + Math.round(b.occ / b.tot * 100) + '%"></i></div><span>' + f + " free of " + b.tot + '</span><div class="cn-acts"><button class="cn-ghost sm" data-h="bed" data-v="' + w[0] + '" data-id="-1">− occupied</button><button class="cn-ghost sm" data-h="bed" data-v="' + w[0] + '" data-id="1">+ occupied</button></div></div>'; }).join("") + "</div>" +
      '<h2 class="cn-h2">Admit a patient</h2>' + card('<div class="cn-row2"><label>Name<input id="ad-n" value="' + esc(S.pre ? S.pre.name : "") + '"></label><label>Age<input id="ad-a" value="' + esc(S.pre ? S.pre.age : "") + '"></label><label>Mobile<input id="ad-m" type="tel" value="' + esc(S.pre ? S.pre.mobile : "") + '"></label><label>Ward<select id="ad-w">' + WARDS.map(function (w) { return '<option value="' + w[0] + '"' + (S.pre && S.pre.ward === w[0] ? " selected" : "") + (free(w[0]) <= 0 ? " disabled" : "") + ">" + w[1] + " (" + free(w[0]) + " free)</option>"; }).join("") + '</select></label><label>Came through<select id="ad-s"><option' + (S.pre && S.pre.src === "Ambulance / ER" ? " selected" : "") + '>Ambulance / ER</option><option>OPD</option><option>PHC referral</option></select></label><label>Scheme<select id="ad-sc"><option value="">None</option><option>JSSK (free maternity / infant care)</option><option>PM-JAY cashless</option><option>State scheme</option></select></label></div><label class="cn-lab">Working diagnosis<input id="ad-dx" value="' + esc(S.pre ? S.pre.dx : "") + '"></label><button class="cn-btn sm" data-h="admit">Admit & allot bed</button>') +
      '<h2 class="cn-h2">Inpatients</h2>' + (ip.length ? '<div class="cn-tbl"><table><tr><th>Patient</th><th>Ward · bed</th><th>Since</th><th>Diagnosis</th><th></th></tr>' + ip.map(function (a) { return "<tr><td><b>" + esc(a.name) + "</b>, " + esc(a.age) + "</td><td>" + esc(WARDS.filter(function (w) { return w[0] === a.ward; })[0][1]) + " · " + esc(a.bed) + "</td><td>" + fmt(a.date) + "</td><td>" + esc(a.dx) + (a.scheme ? "<br><small>" + esc(a.scheme) + "</small>" : "") + '</td><td><button class="cn-ghost sm" data-h="bloodreq" data-id="' + a.id + '">🩸 Request blood</button> <button class="cn-btn sm" data-h="disch" data-id="' + a.id + '">Discharge</button></td></tr>'; }).join("") + "</table></div>" : '<div class="cn-empty">No inpatients recorded on the portal yet.</div>') +
      (S.breqFor ? bloodReqForm() : "") +
      (brq.length ? '<h2 class="cn-h2">Blood requests sent</h2><div class="cn-tbl"><table><tr><th>Patient</th><th>Need</th><th>Blood bank</th><th>Status</th></tr>' + brq.map(function (b) { return "<tr><td>" + esc(b.patient) + "</td><td>" + esc(b.units + " × " + b.group + " " + COMP.filter(function (c) { return c[0] === b.comp; })[0][1]) + " · " + esc(b.urg) + "</td><td>" + esc(b.bank) + "</td><td>" + pill(b.status, "amber") + "</td></tr>"; }).join("") + "</table></div>" : "") +
      '<h2 class="cn-h2">OPD today</h2>' + (opdT.length ? '<div class="cn-tags">' + DEPTS.filter(function (d) { return opdT.some(function (o) { return o.dept === d; }); }).map(function (d) { return pill(d + ": " + opdT.filter(function (o) { return o.dept === d; }).length, "blue"); }).join("") + "</div>" : '<div class="cn-mini">No online OPD tokens today.</div>');
  }
  function bloodReqForm() {
    var a = DB.adm.filter(function (x) { return x.id === S.breqFor; })[0]; banks();
    return '<h2 class="cn-h2">Blood request for ' + esc(a.name) + "</h2>" + card('<div class="cn-row2"><label>Blood group<select id="br-g">' + GROUPS.map(function (g) { return "<option>" + g + "</option>"; }).join("") + '</select></label><label>Component<select id="br-c">' + COMP.map(function (c) { return '<option value="' + c[0] + '">' + c[1] + "</option>"; }).join("") + '</select></label><label>Units<input id="br-u" type="number" value="1" min="1"></label><label>Urgency<select id="br-x"><option>Emergency (within 1 hour)</option><option>Today</option><option>Planned (surgery)</option></select></label><label>Blood bank<select id="br-b">' + Object.keys(DB.banks).map(function (k) { return '<option value="' + k + '">' + esc(DB.banks[k].name) + "</option>"; }).join("") + '</select></label></div><div class="cn-acts"><button class="cn-btn sm" data-h="breqsend">Send request to blood bank</button><button class="cn-ghost sm" data-h="breqcancel">Cancel</button></div>');
  }
  function vDisch() {
    var a = DB.adm.filter(function (x) { return x.id === S.disch; })[0];
    return '<button class="cn-back" data-h="dischback">← Dashboard</button><h2 class="cn-h2">Discharge ' + esc(a.name) + "</h2>" + card('<label class="cn-lab">Final diagnosis<input id="ds-dx" value="' + esc(a.dx) + '"></label><label class="cn-lab">Treatment given<textarea id="ds-tx" rows="2"></textarea></label><label class="cn-lab">Medicines to continue<textarea id="ds-md" rows="2" placeholder="name, dose, how often, how many days"></textarea></label><label class="cn-lab">Advice<textarea id="ds-ad" rows="2" placeholder="diet, rest, danger signs to come back for"></textarea></label><div class="cn-row2"><label>Follow-up after<select id="ds-fu"><option value="">None</option><option value="7">7 days</option><option value="14">14 days</option><option value="30">1 month</option></select></label><label>Follow-up at<select id="ds-fa"><option>This hospital OPD</option><option>Nearest Arogya Mandir / PHC</option></select></label></div><button class="cn-btn" data-h="dischgo">Discharge & send summary to patient</button><div class="cn-mini">The bed is freed and the summary appears under "My admission" on the patient\'s phone. If the follow-up is at the PHC, the ASHA can plan the visit.</div>');
  }

  /* ============================== BLOOD BANK ============================== */
  function banks() {
    if (!DB.banks) { var r = function (a, b) { return a + Math.floor(Math.random() * (b - a + 1)); }; var mk = function (name, d) { var s = {}; GROUPS.forEach(function (g) { s[g] = { wb: r(0, 6), prbc: r(0, 14), plt: r(0, 8), ffp: r(0, 12) }; if (/-/.test(g)) { s[g].prbc = r(0, 3); s[g].plt = r(0, 2); } }); return { name: name, d: d, stock: s, demo: 1 }; };
      DB.banks = { b1: mk("Blood Centre, Sub-District Hospital Baramati", "Pune"), b2: mk("Blood Centre, District Hospital Pune", "Pune"), b3: mk("Charitable Blood Centre, Indapur", "Pune") }; save(); }
    if (!DB.camps) { DB.camps = [{ id: "cp1", date: addDays(6), place: "Gram Panchayat hall, Supe", by: "Blood Centre, SDH Baramati" }, { id: "cp2", date: addDays(13), place: "Arts & Science College, Baramati", by: "Blood Centre, SDH Baramati" }, { id: "cp3", date: addDays(20), place: "Sugar factory, Malegaon", by: "District Hospital Pune" }]; save(); }
    return DB.banks;
  }
  function vBFind() {
    banks(); var g = S.bg || "O+", c = S.bc || "prbc";
    var rows = Object.keys(DB.banks).map(function (k) { var b = DB.banks[k], n = b.stock[g][c]; return [k, b, n]; }).sort(function (a, b) { return b[2] - a[2]; });
    var mine = DB.breq.filter(function (b) { return b.me; }).slice().reverse();
    return '<section class="cn-hero hs-hero3"><div><div class="cn-eye">Blood banks</div><h2>Find blood near you, right now</h2><p>Choose the blood group and component the doctor asked for. Request it from a blood bank with the doctor\'s requisition. Pregnant women and sick infants get free blood at government hospitals under JSSK.</p></div></section>' +
      '<div class="cn-alert amber"><b>Live stock for all licensed blood centres:</b> <a href="https://eraktkosh.mohfw.gov.in/" target="_blank" rel="noopener">e-RaktKosh ↗</a> (Government of India). The list below shows how the portal displays it.</div>' +
      '<div class="cn-sub">Blood group</div><div class="cn-chips wrap">' + GROUPS.map(function (x) { return '<button class="cn-chip' + (g === x ? " on" : "") + '" data-h="bg" data-v="' + x + '">' + x + "</button>"; }).join("") + '</div><div class="cn-sub">Component</div><div class="cn-chips wrap">' + COMP.map(function (x) { return '<button class="cn-chip' + (c === x[0] ? " on" : "") + '" data-h="bc" data-v="' + x[0] + '">' + x[1] + "</button>"; }).join("") + "</div>" +
      '<div class="cn-plist" style="margin-top:10px">' + rows.map(function (r) { var n = r[2]; return '<div class="cn-fac"><div class="cn-fac-ic">🩸</div><div class="cn-fac-b"><b>' + esc(r[1].name) + '</b><div class="cn-mini">' + esc(r[1].d) + " · updated " + hm(Date.now() - 1800000) + '</div><div class="cn-acts">' + (n >= 5 ? pill(n + " units available", "green") : n > 0 ? pill("Only " + n + " left", "amber") : pill("Not available", "red")) + (n > 0 ? '<button class="cn-ghost sm" data-h="breqc" data-id="' + r[0] + '">Request ' + g + "</button>" : "") + "</div></div></div>"; }).join("") + "</div>" +
      (S.creq ? card('<b>Request ' + esc(g) + " " + esc(COMP.filter(function (x) { return x[0] === c; })[0][1]) + " from " + esc(DB.banks[S.creq].name) + '</b><div class="cn-row2"><label>Patient name<input id="cq-p"></label><label>Hospital where admitted<input id="cq-h"></label><label>Units<input id="cq-u" type="number" value="1" min="1"></label><label>Needed<select id="cq-x"><option>Emergency</option><option>Today</option><option>Planned</option></select></label><label>Your mobile<input id="cq-m" type="tel"></label></div><label class="cn-chk"><input type="checkbox" id="cq-r"> I have the doctor\'s requisition form and the patient\'s blood sample</label><div class="cn-acts"><button class="cn-btn sm" data-h="breqcsend">Send request</button><button class="cn-ghost sm" data-h="breqccancel">Cancel</button></div><div class="cn-mini">Blood is issued only against a doctor\'s requisition, after cross-matching with the patient\'s sample. Never pay a middleman for blood.</div>') : "") +
      (mine.length ? '<h2 class="cn-h2">My requests</h2><div class="cn-tbl"><table><tr><th>Patient</th><th>Need</th><th>Blood bank</th><th>Status</th></tr>' + mine.map(function (b) { return "<tr><td>" + esc(b.patient) + "</td><td>" + esc(b.units + " × " + b.group + " " + COMP.filter(function (x) { return x[0] === b.comp; })[0][1]) + "</td><td>" + esc(b.bank) + "</td><td>" + pill(b.status, b.status === "Issued" ? "green" : "amber") + "</td></tr>"; }).join("") + "</table></div>" : "");
  }
  function eligibility(f) {
    var out = [], ok = true, next = null;
    if (f.age && (f.age < 18 || f.age > 65)) { ok = false; out.push("Age must be 18–65 years."); } else if (f.age && f.age > 60 && f.first) { ok = false; out.push("First-time donors should not be older than 60."); }
    if (f.wt && f.wt < 45) { ok = false; out.push("Weight must be at least 45 kg."); }
    if (f.hb && f.hb < 12.5) { ok = false; out.push("Haemoglobin must be at least 12.5 g/dL — eat iron-rich food and check again."); }
    if (f.last) { var gap = f.sex === "F" ? 120 : 90, nx = addDays(gap, f.last); if (nx > ymd(today())) { ok = false; next = nx; out.push("You can donate again from " + fmt(nx) + " (" + gap + " days after your last donation)."); } }
    if (f.ill) { ok = false; out.push("Wait until you are fully well (no fever, cold or new medicines)."); }
    return { ok: ok, why: out, next: next };
  }
  function vDonate() {
    banks(); var me = DB.donor, f = S.ef || {};
    var res = S.ef ? eligibility(f) : null;
    return '<section class="cn-hero hs-hero3"><div><div class="cn-eye">Donate blood</div><h2>One donation can help up to three patients</h2><p>Healthy adults aged 18–65 who weigh at least 45 kg can donate. Men can donate every 90 days and women every 120 days. It takes about 30 minutes.</p></div></section>' +
      card('<b>Can I donate today?</b><div class="cn-row2"><label>Age<input id="ef-a" type="number" value="' + esc(f.age || "") + '"></label><label>Sex<select id="ef-s"><option value="M"' + (f.sex === "M" ? " selected" : "") + '>Male</option><option value="F"' + (f.sex === "F" ? " selected" : "") + '>Female</option></select></label><label>Weight (kg)<input id="ef-w" type="number" value="' + esc(f.wt || "") + '"></label><label>Haemoglobin (g/dL), if known<input id="ef-h" type="number" step="0.1" value="' + esc(f.hb || "") + '"></label><label>Last donation (if any)<input id="ef-l" type="date" value="' + esc(f.last || "") + '"></label></div><div class="cn-checks"><label class="cn-chk"><input type="checkbox" id="ef-f"' + (f.first ? " checked" : "") + '> This is my first donation</label><label class="cn-chk"><input type="checkbox" id="ef-i"' + (f.ill ? " checked" : "") + '> I am unwell or started new medicines recently</label></div><button class="cn-btn sm" data-h="elig">Check</button>' +
        (res ? (res.ok ? '<div class="cn-alert green"><b>Yes — you can most likely donate.</b> The blood centre will check BP, pulse and haemoglobin before donation.</div>' : '<div class="cn-alert amber"><b>Not today.</b><br>' + res.why.map(esc).join("<br>") + "</div>") : "")) +
      (me ? card('<div class="hs-dcard"><div class="hs-dg">' + esc(me.group) + '</div><div><div class="cn-eye dark">Donor card</div><b>' + esc(me.name) + '</b><div class="cn-mini">' + esc(me.district) + " · " + esc(me.mobile) + " · " + DB.gifts.length + " donation(s) recorded" + (me.call ? " · will be called for emergencies" : "") + '</div><div class="cn-mini">' + (me.last ? "Last donated " + fmt(me.last) + " · next from " + fmt(addDays(me.sex === "F" ? 120 : 90, me.last)) : "No donation recorded yet") + '</div></div></div><div class="cn-acts"><button class="cn-ghost sm" data-h="gave">+ I donated today</button><button class="cn-ghost sm" data-h="dout">Remove me</button></div>') :
        card('<b>Register as a voluntary donor</b><div class="cn-row2"><label>Name<input id="dn-n"></label><label>Blood group<select id="dn-g">' + GROUPS.map(function (g) { return "<option>" + g + "</option>"; }).join("") + '<option>Don\'t know</option></select></label><label>Sex<select id="dn-s"><option value="M">Male</option><option value="F">Female</option></select></label><label>Mobile<input id="dn-m" type="tel"></label><label>District<input id="dn-d"></label><label>Last donation<input id="dn-l" type="date"></label></div><label class="cn-chk"><input type="checkbox" id="dn-c" checked> Call me when a patient near me needs my blood group</label><button class="cn-btn sm" data-h="dreg">Register</button>')) +
      '<h2 class="cn-h2">Upcoming donation camps</h2><div class="cn-plist">' + DB.camps.map(function (c) { var j = (me && me.camps || []).indexOf(c.id) >= 0; return '<div class="cn-fac"><div class="cn-fac-ic">⛺</div><div class="cn-fac-b"><b>' + fmt(c.date) + " · " + esc(c.place) + '</b><div class="cn-mini">By ' + esc(c.by) + ' · 9 AM – 4 PM</div><div class="cn-acts">' + (j ? pill("✓ You are coming", "green") : '<button class="cn-ghost sm" data-h="camp" data-id="' + c.id + '">I will come</button>') + "</div></div></div>"; }).join("") + "</div>";
  }
  function vBank() {
    banks(); var me = DB.bankMe;
    if (!me) return '<section class="cn-hero hs-hero3"><div><div class="cn-eye">For blood centres</div><h2>Stock, requests and donors in one place</h2><p>Update stock by group and component, handle requests from hospitals and families, call matching donors in an emergency and plan camps.</p></div></section><div class="cn-acts">' + Object.keys(DB.banks).map(function (k) { return '<button class="cn-ghost" data-h="bme" data-id="' + k + '">Open ' + esc(DB.banks[k].name) + "</button>"; }).join("") + "</div>";
    var B = DB.banks[me], rq = DB.breq.filter(function (b) { return b.bid === me && b.status !== "Issued"; }), low = 0;
    GROUPS.forEach(function (g) { COMP.forEach(function (c) { if (B.stock[g][c[0]] < 3) low++; }); });
    var STEPS = ["Requested", "Sample received — cross-matching", "Ready to issue", "Issued"];
    var needG = rq.length ? rq[0].group : null, donors = DB.donors.concat(DB.donor ? [DB.donor] : []).filter(function (d) { return d.call && (!needG || d.group === needG) && (!d.last || addDays(d.sex === "F" ? 120 : 90, d.last) <= ymd(today())); });
    return '<div class="cn-row"><div><div class="cn-eye dark">Blood bank dashboard</div><h2 class="cn-h2 m0">' + esc(B.name) + '</h2></div><button class="cn-ghost" data-h="bout">Sign out</button></div>' +
      '<div class="cn-kpis">' + kpi(rq.length, "Open requests", rq.length ? "warn" : "") + kpi(rq.filter(function (b) { return /Emergency/.test(b.urg); }).length, "Emergency", rq.some(function (b) { return /Emergency/.test(b.urg); }) ? "bad" : "") + kpi(GROUPS.reduce(function (s, g) { return s + B.stock[g].prbc + B.stock[g].wb; }, 0), "Red-cell units in stock") + kpi(low, "Items below 3 units", low ? "warn" : "") + kpi(donors.length, "Donors ready to call") + "</div>" +
      '<h2 class="cn-h2">Requests</h2>' + (rq.length ? rq.map(function (b) { var k = STEPS.indexOf(b.status); return card('<div class="cn-row"><div>' + (/Emergency/.test(b.urg) ? pill("Emergency", "red") + " " : "") + "<b>" + esc(b.units + " × " + b.group + " " + COMP.filter(function (c) { return c[0] === b.comp; })[0][1]) + "</b> for " + esc(b.patient) + '<div class="cn-mini">' + esc(b.from) + " · " + esc(b.urg) + " · in stock: " + B.stock[b.group][b.comp] + "</div></div>" + pill(b.status, "amber") + '</div><div class="cn-acts">' + (k < 3 ? '<button class="cn-btn sm" data-h="bstep" data-id="' + b.id + '">→ ' + STEPS[k + 1] + "</button>" : "") + "</div>", /Emergency/.test(b.urg) ? "hs-p1" : ""); }).join("") : '<div class="cn-empty">No open requests.</div>') +
      (donors.length && rq.length ? '<h2 class="cn-h2">Donors you can call for ' + esc(needG) + '</h2><div class="cn-tbl"><table><tr><th>Name</th><th>Group</th><th>District</th><th></th></tr>' + donors.map(function (d) { return "<tr><td>" + esc(d.name) + "</td><td>" + esc(d.group) + "</td><td>" + esc(d.district) + '</td><td><a class="cn-ghost sm" href="tel:' + esc(String(d.mobile).replace(/[^\d+]/g, "")) + '">📞 Call</a></td></tr>'; }).join("") + "</table></div>" : "") +
      '<h2 class="cn-h2">Stock (units)</h2><div class="cn-tbl"><table><tr><th>Group</th>' + COMP.map(function (c) { return "<th>" + c[1] + "</th>"; }).join("") + "</tr>" + GROUPS.map(function (g) { return "<tr><th>" + g + "</th>" + COMP.map(function (c) { var n = B.stock[g][c[0]]; return '<td><input type="number" min="0" data-h="stk" data-g="' + g + '" data-c="' + c[0] + '" value="' + n + '" style="width:70px;' + (n < 3 ? "background:#FEF2F2" : "") + '"></td>'; }).join("") + "</tr>"; }).join("") + '</table></div><div class="cn-mini">Platelets keep 5 days, red cells about 35–42 days, plasma frozen for up to a year; plan camps before stock of common groups runs low.</div>' +
      '<h2 class="cn-h2">Camps</h2>' + card('<div class="cn-row2"><label>Date<input id="cm-d" type="date"></label><label>Place<input id="cm-p"></label></div><button class="cn-ghost sm" data-h="campadd">+ Add camp</button>') + '<div class="cn-mini">' + DB.camps.map(function (c) { return fmt(c.date) + " — " + esc(c.place); }).join(" · ") + "</div>";
  }

  /* -------------------------------- events -------------------------------- */
  function onClick(e) {
    var t = e.target.closest("[data-h]"); if (!t) return;
    var a = t.getAttribute("data-h"), id = t.getAttribute("data-id"), v = t.getAttribute("data-v");
    if ((t.tagName === "SELECT" || t.tagName === "INPUT") && t.type !== "button") return;
    if (a === "close") return close();
    if (a === "tab") { S.tab = v; S.disch = null; S.breqFor = null; S.creq = null; render(); return top(); }
    if (a === "more") { S.n += 24; return render(); }
    // ambulance
    if (a === "etype") { snapSos(); S.sd.type = v; render(); return; }
    if (a === "geo") { snapSos(); if (!navigator.geolocation) return toast("Location is not available on this device."); navigator.geolocation.getCurrentPosition(function (p) { S.sd.lat = p.coords.latitude; S.sd.lon = p.coords.longitude; ensureMH().then(render); }, function () { toast("Could not get location. Type the village and district."); }, { timeout: 8000 }); return toast("Finding your location…"); }
    if (a === "sosgo") { snapSos(); var d = S.sd; if (!d.type) return toast("Choose the type of emergency."); if (!d.place && d.lat == null) return toast("Give the village / landmark or use your location."); var r = { id: uid("a"), me: 1, type: d.type, place: d.place, district: d.district, lat: d.lat, lon: d.lon, name: d.name, age: d.age, mobile: d.mobile, conscious: d.conscious, notBreathing: d.notBreathing, bleeding: d.bleeding, status: AST[0], t0: Date.now() }; DB.reqs.push(r); save(); S.tab = "track"; render(); top(); return toast("Request sent. Keep your phone free; the ambulance team will call."); }
    if (a === "opsdemo") { DB.fleet = demoFleet(); save(); ensureMH().then(render); return; }
    if (a === "assign") { var vid = val("fv-" + id), vh = DB.fleet.filter(function (x) { return x.id === vid; })[0]; if (!vh) return toast("No free ambulance."); DB.reqs.forEach(function (r) { if (r.id === id) { r.veh = vh; r.status = AST[2]; r.tAssign = Date.now(); r.eta = Date.now() + (12 + Math.floor(Math.random() * 10)) * 60000; } }); vh.free = false; save(); render(); return toast("Assigned " + vh.no + ". Crew is on the way."); }
    if (a === "astep") { DB.reqs.forEach(function (r) { if (r.id === id) { var k = AST.indexOf(r.status); r.status = AST[Math.min(5, k + 1)]; if (r.status === AST[3]) r.tReach = Date.now(); if (r.status === AST[5]) { r.tDone = Date.now(); DB.fleet.forEach(function (x) { if (r.veh && x.id === r.veh.id) x.free = true; }); } } }); save(); return render(); }
    if (a === "dest") { var hid = val("fd-" + id), hs = [DB.myHospital || demoHosp()].concat(window.MH_DIR ? govHospitals() : []), h = hs.filter(function (x) { return x.id === hid; })[0] || demoHosp(); DB.reqs.forEach(function (r) { if (r.id === id) r.dest = { id: h.id, name: h.name }; }); save(); render(); return toast("Pre-alert sent to " + h.name + " ER."); }
    // hospital
    if (a === "hpick") { var hh = govHospitals().filter(function (x) { return x.id === id; })[0]; if (hh) { DB.myHosp = hh; save(); toast("Saved as your hospital."); render(); } return; }
    if (a === "dept") { S.dept = v; return render(); }
    if (a === "opdgo") { if (!S.dept) return toast("Choose a department."); if (!val("op-n")) return toast("Write the patient's name."); var H = DB.myHosp || demoHosp(), dt = addDays(+val("op-d")), no = DB.opd.filter(function (o) { return o.hid === H.id && o.date === dt && o.dept === S.dept; }).length + 1; DB.opd.push({ id: uid("o"), me: 1, hid: H.id, dept: S.dept, date: dt, no: no, name: val("op-n"), age: val("op-a"), mobile: val("op-m") }); save(); render(); return toast("Token " + S.dept.slice(0, 3).toUpperCase() + "-" + no + " booked."); }
    if (a === "lookup") { S.lookup = val("st-m"); return render(); }
    if (a === "dsview") { var ad = DB.adm.filter(function (x) { return x.id === id; })[0]; return printHTML(dsHTML(ad)); }
    if (a === "hdemo") { DB.hospMe = demoHosp(); DB.myHospital = DB.hospMe; save(); ensureMH().then(render); return; }
    if (a === "hreg") { if (!val("rh-n")) return toast("Hospital name is needed."); DB.hospMe = { id: DB.myHosp && DB.myHosp.name === val("rh-n") ? DB.myHosp.id : uid("h"), name: val("rh-n"), d: val("rh-d"), hfr: val("rh-h") }; DB.myHospital = DB.hospMe; save(); return render(); }
    if (a === "hout") { DB.hospMe = null; save(); return render(); }
    if (a === "erin") { var rr = DB.reqs.filter(function (x) { return x.id === id; })[0]; rr.received = 1; var et = ETYPE.filter(function (x) { return x[0] === rr.type; })[0]; S.pre = { name: rr.name || "Unknown patient", age: rr.age, mobile: rr.mobile, ward: rr.type === "labour" ? "mat" : (!rr.conscious || rr.notBreathing || rr.type === "heart") ? "icu" : rr.type === "child" ? "paed" : "male", src: "Ambulance / ER", dx: et ? et[1].replace(/^\S+\s/, "") : "" }; save(); render(); var el = document.getElementById("ad-n"); if (el) el.scrollIntoView({ block: "center" }); return toast("Patient received. Admission form filled — check and admit."); }
    if (a === "recv") { DB.recv[id] = ymd(today()); save(); return render(); }
    if (a === "bed") { var bd = DB.beds[DB.hospMe.id][v]; bd.occ = Math.max(0, Math.min(bd.tot, bd.occ + (+id))); save(); return render(); }
    if (a === "admit") { if (!val("ad-n")) return toast("Write the patient's name."); var w = val("ad-w"), B = DB.beds[DB.hospMe.id][w]; if (B.occ >= B.tot) return toast("No free bed in this ward."); B.occ++; var adm = { id: uid("ad"), hid: DB.hospMe.id, hname: DB.hospMe.name, name: val("ad-n"), age: val("ad-a"), mobile: val("ad-m"), ward: w, bed: w.toUpperCase().slice(0, 3) + "-" + B.occ, src: val("ad-s"), scheme: val("ad-sc"), dx: val("ad-dx"), date: ymd(today()), status: "Admitted", me: 1 }; DB.adm.push(adm); S.pre = null; save(); render(); return toast("Admitted to bed " + adm.bed + "."); }
    if (a === "disch") { S.disch = id; render(); return top(); }
    if (a === "dischback") { S.disch = null; return render(); }
    if (a === "dischgo") { var ad2 = DB.adm.filter(function (x) { return x.id === S.disch; })[0]; if (!val("ds-tx")) return toast("Write the treatment given."); ad2.status = "Discharged"; ad2.ds = { date: ymd(today()), dx: val("ds-dx"), tx: val("ds-tx"), meds: val("ds-md"), adv: val("ds-ad"), fu: val("ds-fu") ? addDays(+val("ds-fu")) : "", fuAt: val("ds-fa") }; var bb = DB.beds[ad2.hid] && DB.beds[ad2.hid][ad2.ward]; if (bb) bb.occ = Math.max(0, bb.occ - 1); S.disch = null; save(); render(); top(); return toast("Discharged. Summary sent to the patient."); }
    if (a === "bloodreq") { S.breqFor = id; render(); var f = document.getElementById("br-g"); if (f) f.scrollIntoView({ block: "center" }); return; }
    if (a === "breqcancel") { S.breqFor = null; return render(); }
    if (a === "breqsend") { var ad3 = DB.adm.filter(function (x) { return x.id === S.breqFor; })[0], bk = val("br-b"); DB.breq.push({ id: uid("bq"), hid: DB.hospMe.id, from: DB.hospMe.name, patient: ad3.name, group: val("br-g"), comp: val("br-c"), units: +val("br-u") || 1, urg: val("br-x"), bid: bk, bank: DB.banks[bk].name, status: "Requested" }); S.breqFor = null; save(); render(); return toast("Request sent to the blood bank."); }
    // blood
    if (a === "bg") { S.bg = v; return render(); }
    if (a === "bc") { S.bc = v; return render(); }
    if (a === "breqc") { S.creq = id; render(); var c1 = document.getElementById("cq-p"); if (c1) c1.scrollIntoView({ block: "center" }); return; }
    if (a === "breqccancel") { S.creq = null; return render(); }
    if (a === "breqcsend") { if (!val("cq-p") || !val("cq-m")) return toast("Patient name and your mobile are needed."); if (!val("cq-r")) return toast("A doctor's requisition is needed to issue blood."); DB.breq.push({ id: uid("bq"), me: 1, from: "Family · " + val("cq-h") + " · 📞 " + val("cq-m"), patient: val("cq-p"), group: S.bg || "O+", comp: S.bc || "prbc", units: +val("cq-u") || 1, urg: val("cq-x"), bid: S.creq, bank: DB.banks[S.creq].name, status: "Requested" }); S.creq = null; save(); render(); return toast("Request sent. Take the requisition and sample to the blood bank."); }
    if (a === "elig") { S.ef = { age: +val("ef-a") || 0, sex: val("ef-s"), wt: +val("ef-w") || 0, hb: +val("ef-h") || 0, last: val("ef-l"), first: val("ef-f"), ill: val("ef-i") }; return render(); }
    if (a === "dreg") { if (!val("dn-n") || !val("dn-m")) return toast("Name and mobile are needed."); DB.donor = { name: val("dn-n"), group: val("dn-g"), sex: val("dn-s"), mobile: val("dn-m"), district: val("dn-d"), last: val("dn-l"), call: val("dn-c"), camps: [] }; save(); render(); return toast("Thank you for registering as a donor."); }
    if (a === "dout") { DB.donor = null; save(); return render(); }
    if (a === "gave") { DB.donor.last = ymd(today()); DB.gifts.push(ymd(today())); save(); render(); return toast("Thank you! Next donation from " + fmt(addDays(DB.donor.sex === "F" ? 120 : 90)) + "."); }
    if (a === "camp") { if (!DB.donor) return toast("Register as a donor first."); DB.donor.camps = (DB.donor.camps || []).concat(id); save(); render(); return toast("See you at the camp."); }
    if (a === "bme") { DB.bankMe = id; save(); return render(); }
    if (a === "bout") { DB.bankMe = null; save(); return render(); }
    if (a === "bstep") { var STEPS = ["Requested", "Sample received — cross-matching", "Ready to issue", "Issued"]; DB.breq.forEach(function (b) { if (b.id === id) { var k = STEPS.indexOf(b.status); b.status = STEPS[k + 1]; if (b.status === "Issued") { var s = DB.banks[b.bid].stock[b.group]; s[b.comp] = Math.max(0, s[b.comp] - b.units); } } }); save(); return render(); }
    if (a === "campadd") { if (!val("cm-d") || !val("cm-p")) return toast("Date and place are needed."); DB.camps.push({ id: uid("cp"), date: val("cm-d"), place: val("cm-p"), by: DB.banks[DB.bankMe].name }); DB.camps.sort(function (x, y) { return x.date < y.date ? -1 : 1; }); save(); render(); return toast("Camp added. Donors see it under Donate blood."); }
  }
  function snapSos() { var d = S.sd; if (!d) return; d.conscious = val("sq-c") === true || (document.getElementById("sq-c") ? document.getElementById("sq-c").checked : d.conscious); d.notBreathing = document.getElementById("sq-b") ? document.getElementById("sq-b").checked : d.notBreathing; d.bleeding = document.getElementById("sq-bl") ? document.getElementById("sq-bl").checked : d.bleeding; }
  function onChange(e) {
    var t = e.target, a = t.getAttribute("data-h");
    if (a === "fd") { S.d = t.value; S.n = 24; return render(); }
    if (a === "stk") { DB.banks[DB.bankMe].stock[t.getAttribute("data-g")][t.getAttribute("data-c")] = Math.max(0, +t.value || 0); save(); }
  }
  function onInput(e) {
    var t = e.target;
    if (t.hasAttribute("data-sd") && S.sd) { S.sd[t.getAttribute("data-sd")] = t.value; return; }
    if (t.getAttribute("data-h") === "fq") { S.q = t.value; S.n = 24; clearTimeout(onInput.tm); onInput.tm = setTimeout(function () { var p = t.selectionStart; render(); var n = document.querySelector('#hs-root [data-h="fq"]'); if (n) { n.focus(); try { n.setSelectionRange(p, p); } catch (x) {} } }, 300); }
  }

  /* ------------------------------ open/close ------------------------------ */
  function open(mod, tab) { init(); S.mod = mod; S.tab = tab || MODS[mod][2][0][0]; S.disch = S.breqFor = S.creq = null; S.q = ""; S.d = ""; S.n = 24; var r = root(); [].forEach.call(r.querySelectorAll(".cn-toast"), function (x) { x.remove(); }); r.classList.add("on"); document.documentElement.style.overflow = "hidden"; render(); top(); }
  function close() { var r = document.getElementById("hs-root"); if (r) r.classList.remove("on"); document.documentElement.style.overflow = ""; }
  window.openAmbulance = function (t) { open("amb", t); };
  window.openHospital = function (t) { open("hosp", t); };
  window.openBlood = function (t) { open("blood", t); };
  document.addEventListener("keydown", function (e) { var r = document.getElementById("hs-root"); if (e.key === "Escape" && r && r.classList.contains("on")) close(); });

  /* -------------------------------- styles -------------------------------- */
  var css = document.createElement("style");
  css.textContent = [
    "#hs-root{position:fixed;inset:0;z-index:99998;display:none;background:rgba(15,23,42,.5);backdrop-filter:blur(3px)}#hs-root.on{display:flex;justify-content:center}",
    "#hs-root .cn-hero.hs-hero{background:linear-gradient(135deg,#991B1B,#DC2626)!important}#hs-root .cn-hero.hs-hero2{background:linear-gradient(135deg,#1E3A8A,#2563EB)!important}#hs-root .cn-hero.hs-hero3{background:linear-gradient(135deg,#881337,#E11D48)!important}",
    "#hs-root h2{font-family:'Source Sans 3',system-ui,sans-serif!important;font-weight:700!important;letter-spacing:0!important}#hs-root .cn-hero h2{color:#fff!important;margin:4px 0 6px;font-size:24px}#hs-root .cn-h2{color:#14213D!important;font-size:18px;margin:20px 0 10px}#hs-root .cn-h2.m0{margin:2px 0}",
    "#hs-root input,#hs-root select,#hs-root textarea{border:1px solid #D7E0EC;border-radius:10px;padding:8px 10px;font:14px inherit;font-family:inherit;background:#fff;color:#14213D;max-width:100%}#hs-root textarea{width:100%;box-sizing:border-box}",
    "#hs-root .cn-btn{display:inline-block;background:#fff!important;color:#111827!important;border:1.5px solid #1F2937!important;box-shadow:0 2px 0 #1F2937!important;border-radius:12px;padding:11px 18px;font:700 14.5px inherit;font-family:inherit;cursor:pointer;text-decoration:none}#hs-root .cn-btn.sm{padding:8px 13px;font-size:13.5px}",
    "#hs-root .cn-ghost{display:inline-block;background:#fff!important;color:#1F2937!important;border:1px solid #D1D5DB!important;border-radius:10px;padding:8px 12px;font:600 13.5px inherit;font-family:inherit;cursor:pointer;text-decoration:none}#hs-root .cn-ghost.sm{padding:5px 9px;font-size:12.5px}",
    "#hs-root .cn-tabs button.on{color:#111827!important;border-bottom:3px solid #1F2937!important;font-weight:700!important}#hs-root .cn-chip.on{background:#F3F4F6!important;border:2px solid #1F2937!important;color:#111827!important}",
    ".hs-sos{display:flex;gap:16px;align-items:center;flex-wrap:wrap;background:#FEF2F2;border:2px solid #FCA5A5;border-radius:16px;padding:16px}#hs-root .hs-big{display:inline-block;background:#DC2626!important;color:#fff!important;font-size:22px;font-weight:800;padding:16px 26px;border-radius:14px;text-decoration:none;box-shadow:0 6px 16px rgba(220,38,38,.35)}",
    ".hs-p1{border-left:5px solid #DC2626}",
    ".hs-beds{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:8px}.hs-bed{background:#fff;border:1px solid #E3E9F2;border-radius:12px;padding:12px}.hs-bed.low{border-color:#F59E0B}.hs-bed.full{border-color:#DC2626;background:#FEF2F2}.hs-bed span{font-size:13px;color:#4A5A75}.hs-bar{height:8px;background:#E5E7EB;border-radius:6px;margin:6px 0;overflow:hidden}.hs-bar i{display:block;height:100%;background:#1E40AF}",
    ".hs-dcard{display:flex;gap:14px;align-items:center}.hs-dg{width:64px;height:64px;border-radius:50%;background:#FFE4E6;color:#9F1239;display:grid;place-items:center;font-weight:800;font-size:20px}",
    "#hs-print{display:none}@media print{html.hs-printing body>*:not(#hs-print){display:none!important}html.hs-printing #hs-print{display:block!important}}"
  ].join("");
  document.head.appendChild(css);

  /* ------------- launch buttons on the existing service pages ------------- */
  var HOOK = [[/^Ambulance/i, "🚑  Open Ambulance: emergency help, first aid, tracking & control room  →", "amb"], [/^Government hospitals$/i, "🏥  Open Government hospitals: OPD token, beds, admission & hospital desk  →", "hosp"], [/^Blood banks$/i, "🩸  Open Blood banks: find blood, request, donate & blood bank desk  →", "blood"]];
  function inject() {
    var hs = document.querySelectorAll("h1,h2,h3");
    for (var i = 0; i < hs.length; i++) {
      var tx = hs[i].textContent.trim(), h = null; HOOK.forEach(function (x) { if (x[0].test(tx)) h = x; });
      if (h && !hs[i].closest("#hs-root") && hs[i].parentElement && !hs[i].parentElement.querySelector(".hs-launch")) {
        var b = document.createElement("button"); b.className = "cn-launch hs-launch"; b.textContent = h[1]; b.setAttribute("data-mod", h[2]);
        b.addEventListener("click", function (ev) { ev.preventDefault(); ev.stopPropagation(); open(this.getAttribute("data-mod")); });
        (hs[i].nextElementSibling || hs[i]).insertAdjacentElement("afterend", b);
      }
    }
  }
  var sch = false, mo = new MutationObserver(function () { if (sch) return; sch = true; requestAnimationFrame(function () { sch = false; inject(); }); });
  if (document.body) mo.observe(document.body, { childList: true, subtree: true });
  inject();
})();
