/* ============================================================================
   Care Network: two connected modules that share one store.

   1. Ayushman Arogya Mandir / PHC  (service key: phc)   window.openAAM()
      Citizen: choose my centre from the real facility registry, 12 service
      packages, free medicines & tests, OPD token, feedback.
      Centre (MO / CHO): register the centre, live OPD queue, ASHA referrals
      in, referrals out, medicine stock with indent, weekly schedule,
      7-day footfall.

   2. ASHA / ANM  (service key: asha)   window.openASHA()
      ASHA: today's due list (pregnancy, newborn, child vaccines, BP / sugar,
      TB), household register, visit form with danger signs, one-tap
      referral that lands in the PHC queue, referral outcomes, monthly work.
      Citizen: request a home visit.

   The loop: ASHA refers -> PHC queue shows "ASHA referral" -> MO marks the
   outcome -> ASHA sees it and gets a follow-up due date.
   Storage: localStorage "bh-care-v1" (this browser only, demo data marked).
   ========================================================================== */
(function () {
  "use strict";
  if (window.__bhCare) return; window.__bhCare = 1;

  /* ------------------------------ store ---------------------------------- */
  var KEY = "bh-care-v1";
  function load() { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch (e) { return {}; } }
  var DB = load();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(DB)); } catch (e) {} }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function uid(p) { return (p || "x") + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); }
  function iso(d) { var p = function (n) { return (n < 10 ? "0" : "") + n; }; return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()); }
  function today() { var d = new Date(); d.setHours(0, 0, 0, 0); return d; }
  function addDays(n, from) { var d = from ? new Date(from + "T00:00:00") : today(); d.setDate(d.getDate() + n); return iso(d); }
  function daysBetween(a, b) { return Math.round((new Date(b + "T00:00:00") - new Date(a + "T00:00:00")) / 864e5); }
  function fmt(isoD) { if (!isoD) return "—"; return new Date(isoD + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" }); }
  function now() { return new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }); }

  /* ---------------------------- official facts ---------------------------- */
  // Source: MoHFW / PIB updates on Ayushman Arogya Mandirs (12 packages; 172 drugs & 63 tests at PHC-AAM, 106 drugs & 14 tests at SHC-AAM).
  var PACKAGES = [
    ["🤰", "Pregnancy & childbirth", "Check-ups, tests, iron & calcium, birth planning"],
    ["👶", "Newborn & infant care", "Home visits, weight, breastfeeding, danger signs"],
    ["🧒", "Child & adolescent health", "Growth, vaccines, anaemia, adolescent counselling"],
    ["💊", "Family planning & reproductive health", "Contraceptives, counselling, RTI / STI care"],
    ["🦟", "Communicable diseases", "Fever, TB, malaria, leprosy — tests and national programme drugs"],
    ["🤒", "Simple illness OPD", "Cough, cold, diarrhoea, minor injuries"],
    ["🩺", "Non-communicable diseases", "BP, sugar, oral / breast / cervical cancer screening and monthly medicines"],
    ["👁️", "Eye & ENT care", "Vision and hearing checks, referral"],
    ["🦷", "Oral health", "Dental check-up and advice"],
    ["🧓", "Elderly & palliative care", "Home-based care, pain relief, support for families"],
    ["🚑", "Emergency & trauma first aid", "Stabilise, first aid, call 108 and refer"],
    ["🧠", "Mental health", "Screening, counselling, Tele-MANAS 14416"]
  ];
  var FREE = { phc: [172, 63], sc: [106, 14], hwc: [106, 14], chc: [300, null] };
  var TYPES = { phc: "Primary Health Centre (PHC-AAM)", sc: "Sub Centre (SHC-AAM)", hwc: "Ayushman Arogya Mandir", chc: "Community Health Centre / Rural Hospital" };
  var STOCK0 = [["Paracetamol 500 mg", "tab", 1200, 500], ["Amlodipine 5 mg", "tab", 900, 600], ["Metformin 500 mg", "tab", 1500, 800], ["Telmisartan 40 mg", "tab", 320, 400], ["ORS sachet", "sachet", 260, 200], ["Zinc 20 mg", "tab", 140, 300], ["Iron-folic acid (IFA)", "tab", 2400, 1000], ["Calcium 500 mg", "tab", 800, 600], ["Amoxicillin 500 mg", "cap", 380, 300], ["Albendazole 400 mg", "tab", 90, 150], ["Rapid malaria test (RDT)", "kit", 45, 50], ["Haemoglobin test strips", "strip", 300, 200], ["Glucometer strips", "strip", 120, 250], ["Pregnancy test kit", "kit", 60, 40]];

  /* ------------------------- facility directory -------------------------- */
  var CARE_T = ["phc", "sc", "hwc", "chc"];
  var DIRC = {};
  function curState() { try { return (window.P && P.st && P.st !== "all") ? P.st : "Maharashtra"; } catch (e) { return "Maharashtra"; } }
  function addScript(src) { return new Promise(function (ok, no) { var s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = function () { s.remove(); no(); }; document.head.appendChild(s); }); }
  function slug(x) { return String(x).toLowerCase().replace(/[^a-z]+/g, "-").replace(/^-|-$/g, ""); }
  function loadDir(st) {
    if (DIRC[st]) return Promise.resolve(DIRC[st]);
    var mh = st === "Maharashtra" ? (window.MH_DIR ? Promise.resolve(window.MH_DIR) : addScript("data/mh_dir.js").then(function () { return window.MH_DIR; }, function () { return null; })) : Promise.resolve(null);
    var os = (window.OSM_DIR && window.OSM_DIR[st]) ? Promise.resolve(window.OSM_DIR[st]) : addScript("data/osm/" + slug(st) + ".js").then(function () { return (window.OSM_DIR || {})[st] || null; }, function () { return null; });
    return Promise.all([mh, os]).then(function (r) {
      var out = { districts: [], list: [], src: [] };
      if (r[0]) {
        var j = r[0]; out.districts = j.districts.slice(); out.src.push("Government facility registry (NHA HFR, open-data compilation)");
        j.fac.forEach(function (f) { var t = j.tkeys[f[1]]; if (CARE_T.indexOf(t) >= 0) out.list.push({ name: f[0], t: t, d: j.districts[f[2]] || "", area: f[3] || "", addr: f[4] || "", pin: f[5] || "", lat: f[6], lon: f[7], ph: f[11] || "", reg: 1 }); });
      }
      if (r[1]) {
        var o = r[1]; if (!out.districts.length) out.districts = o.districts.slice(); out.src.push(o.src || "OpenStreetMap contributors (ODbL)");
        var tk = ["phc", "sc", "hwc", "chc", "hosp", "mc", "clinic", "dental", "lab", "img", "dial", "pharm", "ayush", "physio", "blood", "cath"];
        if (!r[0]) o.fac.forEach(function (f) { var t = tk[f[1]]; if (CARE_T.indexOf(t) >= 0) out.list.push({ name: f[0], t: t, d: o.districts[f[2]] || "", area: f[3] || "", addr: f[4] || "", pin: f[5] || "", lat: f[6], lon: f[7], ph: f[10] || "", reg: 0 }); });
      }
      out.list.sort(function (a, b) { return a.name.localeCompare(b.name); });
      DIRC[st] = out; return out;
    });
  }
  function centreId(c) { return slug(c.name + "-" + c.d).slice(0, 60); }
  function mapLink(c) { return c.lat != null ? "https://www.google.com/maps/dir/?api=1&destination=" + c.lat + "," + c.lon : "https://www.google.com/maps/search/" + encodeURIComponent(c.name + " " + c.d); }

  /* ----------------------------- shared data ------------------------------ */
  DB.tokens = DB.tokens || []; DB.refs = DB.refs || []; DB.hh = DB.hh || null; DB.visits = DB.visits || [];
  DB.stock = DB.stock || {}; DB.sched = DB.sched || {}; DB.fb = DB.fb || []; DB.reqs = DB.reqs || [];
  DB.my = DB.my || null; DB.centre = DB.centre || null; DB.asha = DB.asha || null; DB.foot = DB.foot || {};
  function myCentreForAsha() { return (DB.asha && DB.asha.centre) || DB.centre || DB.my; }

  function seedHouseholds() {
    var t = function (n) { return addDays(n); };
    return [
      { id: "h1", head: "Ramesh Jadhav", ward: "Ward 1", mobile: "9xxxxxx101", demo: 1, m: [
        { id: "m1", name: "Sunita Jadhav", sex: "F", age: 24, preg: { lmp: t(-196) }, lastVisit: t(-35) },
        { id: "m2", name: "Ramesh Jadhav", sex: "M", age: 29 },
        { id: "m3", name: "Baby of Sunita (Aarav)", sex: "M", dob: t(-71), vacc: ["Birth", "6 weeks"] }] },
      { id: "h2", head: "Vithabai Pawar", ward: "Ward 1", mobile: "9xxxxxx102", demo: 1, m: [
        { id: "m4", name: "Vithabai Pawar", sex: "F", age: 67, ncd: { bp: [152, 96], date: t(-40) } },
        { id: "m5", name: "Kisan Pawar", sex: "M", age: 45, tb: { start: t(-60) } }] },
      { id: "h3", head: "Ganesh More", ward: "Ward 2", mobile: "9xxxxxx103", demo: 1, m: [
        { id: "m6", name: "Pooja More", sex: "F", age: 21, newborn: { dob: t(-6), place: "PHC" } },
        { id: "m7", name: "Baby of Pooja", sex: "F", dob: t(-6), vacc: ["Birth"] }] },
      { id: "h4", head: "Shaikh Anwar", ward: "Ward 2", mobile: "9xxxxxx104", demo: 1, m: [
        { id: "m8", name: "Shaikh Anwar", sex: "M", age: 52, ncd: { sugar: 212, date: t(-28) } },
        { id: "m9", name: "Ruksana Shaikh", sex: "F", age: 47 }] },
      { id: "h5", head: "Laxmi Shinde", ward: "Ward 3", mobile: "9xxxxxx105", demo: 1, m: [
        { id: "m10", name: "Laxmi Shinde", sex: "F", age: 31, preg: { lmp: t(-62) } },
        { id: "m11", name: "Om Shinde", sex: "M", dob: t(-290), vacc: ["Birth", "6 weeks", "10 weeks", "14 weeks"] }] }
    ];
  }

  /* --------------------------- due-list engine ----------------------------- */
  // UIP schedule (simplified; always check the MCP card). Ages in days.
  var VACC = [["Birth", 0], ["6 weeks", 42], ["10 weeks", 70], ["14 weeks", 98], ["9 months", 270], ["16 months", 480]];
  var VACC_NAMES = { "Birth": "BCG, OPV-0, Hep B birth dose", "6 weeks": "OPV-1, Pentavalent-1, Rota-1, fIPV-1, PCV-1", "10 weeks": "OPV-2, Pentavalent-2, Rota-2", "14 weeks": "OPV-3, Pentavalent-3, Rota-3, fIPV-2, PCV-2", "9 months": "MR-1, PCV booster, fIPV-3 (+ JE-1 where applicable)", "16 months": "MR-2, DPT booster-1, OPV booster (+ JE-2)" };
  var HBNC = [3, 7, 14, 21, 28, 42];
  function dueList() {
    var out = [], T = iso(today());
    (DB.hh || []).forEach(function (h) {
      h.m.forEach(function (p) {
        var lv = p.lastVisit;
        if (p.preg && p.preg.lmp) {
          var wk = Math.floor(daysBetween(p.preg.lmp, T) / 7);
          if (wk <= 42 && (!lv || daysBetween(lv, T) >= 28)) out.push({ h: h, p: p, kind: "anc", pri: wk >= 28 ? 2 : 1, what: "Pregnancy check-up (week " + wk + ")", why: wk >= 28 ? "Third trimester: BP, swelling, baby movements, birth plan" : "Monthly visit: BP, weight, IFA & calcium, next ANC at the AAM" });
        }
        if (p.newborn && p.newborn.dob) {
          var age = daysBetween(p.newborn.dob, T), done = p.hbnc || [];
          HBNC.forEach(function (d) { if (age >= d - 1 && age <= d + 2 && done.indexOf(d) < 0) out.push({ h: h, p: p, kind: "hbnc", pri: 2, what: "Home-based newborn care: day " + d + " visit", why: "Weigh baby, check feeding, warmth, cord, jaundice; mother's health" }); });
        }
        if (p.dob && !p.newborn) {
          var a = daysBetween(p.dob, T), given = p.vacc || [];
          VACC.forEach(function (v) { if (a >= v[1] && given.indexOf(v[0]) < 0 && a - v[1] < 120) out.push({ h: h, p: p, kind: "vacc", pri: a - v[1] > 14 ? 2 : 1, what: "Vaccines due: " + v[0], why: VACC_NAMES[v[0]] + (a - v[1] > 14 ? " — overdue by " + (a - v[1]) + " days" : "") }); });
        }
        if (p.ncd && (!lv || daysBetween(lv, T) >= 30)) {
          var bad = (p.ncd.bp && (p.ncd.bp[0] >= 140 || p.ncd.bp[1] >= 90)) || (p.ncd.sugar && p.ncd.sugar >= 200);
          out.push({ h: h, p: p, kind: "ncd", pri: bad ? 2 : 1, what: "BP / sugar follow-up", why: (p.ncd.bp ? "Last BP " + p.ncd.bp.join("/") : "") + (p.ncd.sugar ? " Last sugar " + p.ncd.sugar + " mg/dL" : "") + " — check medicines taken, monthly refill" });
        }
        if (p.tb && (!lv || daysBetween(lv, T) >= 7)) out.push({ h: h, p: p, kind: "tb", pri: 1, what: "TB treatment support", why: "Check daily doses, side effects, Ni-kshay nutrition support" });
        if (!p.preg && !p.dob && !p.ncd && p.age >= 30 && !p.screened) out.push({ h: h, p: p, kind: "cbac", pri: 0, what: "NCD risk screening (age 30+)", why: "Fill the risk checklist; refer for BP / sugar check at the AAM" });
      });
    });
    (DB.refs || []).forEach(function (r) { if (r.status === "Seen" && r.follow && r.follow <= T && !r.fdone) { var hh = (DB.hh || []).filter(function (h) { return h.id === r.hid; })[0]; if (hh) out.push({ h: hh, p: hh.m.filter(function (m) { return m.id === r.pid; })[0], kind: "fup", pri: 2, ref: r.id, what: "Follow-up after PHC visit", why: "PHC outcome: " + r.outcome + (r.advice ? " — " + r.advice : "") }); } });
    if (DB.fam && DB.fam.members && DB.fam.members.length) { DB.famSeen = DB.famSeen || {}; famPlan().forEach(function (o) { if (o.st === "over" && ["anc", "vacc", "visit"].indexOf(o.kind) >= 0 && !(DB.famSeen[o.key] && daysBetween(DB.famSeen[o.key], T) < 7)) out.push({ h: { head: DB.fam.head || "Family", ward: DB.fam.village || "", id: "" }, p: { name: o.who, id: "" }, kind: "fam", famKey: o.key, pri: 2, what: "Overdue in family plan: " + o.t, why: "Due " + fmt(o.d) + " · " + o.w + " · registered by the family on the portal" + (DB.fam.mobile ? " · 📞 " + DB.fam.mobile : "") }); }); }
    (DB.reqs || []).forEach(function (q) { if (!q.done) out.push({ h: { head: q.name, ward: q.place, id: "" }, p: { name: q.name, id: "" }, kind: "req", req: q.id, pri: 1, what: "Home visit requested by citizen", why: q.reason + " · " + q.mobile }); });
    return out.sort(function (a, b) { return b.pri - a.pri; });
  }

  /* --------------------------- danger sign rules --------------------------- */
  var DANGER = {
    anc: ["Bleeding from vagina", "Severe headache or blurred vision", "Fits / convulsions", "High fever", "Baby moving less", "Swelling of face or hands", "Severe stomach pain", "Water broke before labour"],
    hbnc: ["Not feeding well", "Fast or difficult breathing", "Too cold or too hot", "Yellow palms or soles", "Fits / convulsions", "Red or pus at the cord", "Very weak / unconscious"],
    ncd: ["Chest pain", "Sudden weakness of face, arm or leg", "Breathlessness", "Fainting"],
    tb: ["Coughing blood", "Yellow eyes (jaundice)", "Vomiting every dose", "Breathlessness"],
    gen: ["Unconscious", "Severe bleeding", "Breathlessness", "Fits / convulsions"]
  };
  function assess(kind, v) {
    var sev = 0, notes = [];
    if (v.signs && v.signs.length) { sev = 2; notes.push("Danger sign: " + v.signs.join(", ")); }
    if (v.sys) { if (v.sys >= 180 || v.dia >= 110) { sev = 2; notes.push("BP " + v.sys + "/" + v.dia + " is very high"); } else if (v.sys >= 140 || v.dia >= 90) { sev = Math.max(sev, 1); notes.push("BP " + v.sys + "/" + v.dia + " is high"); } }
    if (v.sugar) { if (v.sugar >= 300 || v.sugar < 70) { sev = 2; notes.push("Sugar " + v.sugar + " mg/dL needs urgent care"); } else if (v.sugar >= 200) { sev = Math.max(sev, 1); notes.push("Sugar " + v.sugar + " mg/dL is high"); } }
    if (v.temp && v.temp >= 102) { sev = Math.max(sev, kind === "hbnc" ? 2 : 1); notes.push("Fever " + v.temp + "°F"); }
    if (kind === "anc" && v.sys >= 140) { sev = 2; }
    return { sev: sev, notes: notes };
  }

  /* ------------------------------- UI shell -------------------------------- */
  var S = { mod: "aam", tab: "", st: curState(), d: "", q: "", n: 30, sel: null, visit: null, hhEdit: null };
  function shell(title, sub, tabs) {
    var r = document.getElementById("cn-root");
    if (!r) {
      r = document.createElement("div"); r.id = "cn-root";
      r.innerHTML = '<div class="cn-shell" role="dialog"><header class="cn-top"><button class="cn-x0" data-c="close" aria-label="Close">←</button><div class="cn-top-t"><b></b><span></span></div><button class="cn-x0" data-c="close" aria-label="Close">✕</button></header><nav class="cn-tabs"></nav><div class="cn-body"></div></div>';
      document.body.appendChild(r);
      r.addEventListener("click", onClick); r.addEventListener("change", onChange); r.addEventListener("input", onInput);
    }
    r.querySelector(".cn-top-t b").textContent = title; r.querySelector(".cn-top-t span").textContent = sub;
    r.querySelector(".cn-tabs").innerHTML = tabs.map(function (t) { return '<button class="' + (S.tab === t[0] ? "on" : "") + '" data-c="tab" data-v="' + t[0] + '">' + t[1] + "</button>"; }).join("");
    return r;
  }
  function paint(html) { var b = document.querySelector("#cn-root .cn-body"); if (b) b.innerHTML = '<div class="cn-in">' + html + "</div>"; }
  function render() {
    if (S.mod === "aam") {
      shell("Ayushman Arogya Mandir / PHC", "Free primary care near you · centre dashboard", [["plan", "👪 My family plan"], ["find", "📍 My centre"], ["svc", "🩺 Free services"], ["token", "🎟️ OPD token"], ["centre", "🏥 Centre dashboard"]]);
      if (S.tab === "plan") return paint(vPlan());
      if (S.tab === "find") return vFind(); if (S.tab === "svc") return paint(vSvc()); if (S.tab === "token") return paint(vToken()); return paint(vCentre());
    }
    shell("ASHA / ANM", "Home visits, due list and referrals to the PHC", [["today", "📋 Today"], ["hh", "🏠 Households"], ["refs", "↗️ Referrals"], ["work", "📈 My month"], ["ask", "🙋 Request a visit"]]);
    if (S.tab === "today") return paint(S.visit ? vVisit() : vToday()); if (S.tab === "hh") return paint(vHH()); if (S.tab === "refs") return paint(vRefs()); if (S.tab === "work") return paint(vWork()); return paint(vAsk());
  }
  function toast(t) { [].forEach.call(document.querySelectorAll("#cn-root .cn-toast"), function (x) { x.remove(); }); var d = document.createElement("div"); d.className = "cn-toast"; d.textContent = t; document.getElementById("cn-root").appendChild(d); setTimeout(function () { d.remove(); }, 2800); }
  function top() { var b = document.querySelector("#cn-root .cn-body"); if (b) b.scrollTop = 0; }
  function card(h) { return '<div class="cn-card">' + h + "</div>"; }
  function kpi(n, t, cls) { return '<div class="cn-kpi ' + (cls || "") + '"><b>' + n + "</b><span>" + t + "</span></div>"; }
  function sel(id, arr, v, all) { return '<select data-c="' + id + '">' + (all ? '<option value="">' + all + "</option>" : "") + arr.map(function (x) { return "<option" + (x === v ? " selected" : "") + ">" + esc(x) + "</option>"; }).join("") + "</select>"; }
  var STATES = ["Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chandigarh", "Chhattisgarh", "Delhi", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jammu and Kashmir", "Jharkhand", "Karnataka", "Kerala", "Ladakh", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal"];

  /* ------------------------------ AAM: citizen ----------------------------- */
  function vFind() {
    paint('<div class="cn-mini">Loading the facility list for ' + esc(S.st) + "…</div>");
    loadDir(S.st).then(function (dir) {
      if (S.tab !== "find" || S.mod !== "aam") return;
      var list = dir.list.filter(function (c) { return (!S.d || c.d === S.d) && (!S.q || (c.name + " " + c.area + " " + c.addr + " " + c.pin).toLowerCase().indexOf(S.q.toLowerCase()) >= 0); });
      var my = DB.my;
      var h = '<section class="cn-hero"><div><div class="cn-eye">Ayushman Arogya Mandir</div><h2>Free check-ups, medicines and tests near your home</h2><p>Choose your nearest centre once. Then book an OPD token, see what is free there, and get reminders from your ASHA.</p></div></section>';
      if (my) h += card('<div class="cn-row"><div><div class="cn-eye dark">My centre</div><b class="cn-big">' + esc(my.name) + "</b><div class=\"cn-mini\">" + esc(TYPES[my.t] || "") + " · " + esc([my.area, my.d].filter(Boolean).join(", ")) + '</div></div><div class="cn-acts"><a class="cn-btn" href="' + mapLink(my) + '" target="_blank" rel="noopener">Directions ↗</a>' + (my.ph ? '<a class="cn-ghost" href="tel:' + esc(String(my.ph).replace(/[^\d+]/g, "")) + '">📞 Call</a>' : "") + '<button class="cn-ghost" data-c="tab" data-v="token">🎟️ Get OPD token</button></div></div>' + freeLine(my.t));
      h += '<div class="cn-filters">' + sel("st", STATES, S.st) + sel("d", dir.districts, S.d, "All districts") + '<input class="cn-in-q" data-c="q" placeholder="Village, taluka, PIN or centre name" value="' + esc(S.q) + '"></div>';
      if (!dir.list.length) h += '<div class="cn-empty">No facility list is available for ' + esc(S.st) + " yet (southern states need the southern OpenStreetMap extract). Ask your ASHA for the nearest Arogya Mandir.</div>";
      else {
        h += '<div class="cn-mini">' + list.length.toLocaleString("en-IN") + " PHCs, sub-centres, Arogya Mandirs and CHCs" + (S.d ? " in " + esc(S.d) : "") + ". Source: " + esc(dir.src.join(" + ")) + ".</div>";
        h += '<div class="cn-list">' + list.slice(0, S.n).map(function (c) {
          var isMy = my && centreId(my) === centreId(c);
          return '<div class="cn-fac"><div class="cn-fac-ic">' + (c.t === "chc" ? "🏥" : c.t === "phc" ? "🏨" : "🏠") + '</div><div class="cn-fac-b"><b>' + esc(c.name) + '</b><div class="cn-mini">' + esc(TYPES[c.t]) + (c.reg ? ' · <span class="cn-pill green">Registry</span>' : ' · <span class="cn-pill">OpenStreetMap</span>') + "</div><div class=\"cn-mini\">📍 " + esc([c.addr || c.area, c.d, c.pin].filter(Boolean).join(", ")) + '</div><div class="cn-acts"><a class="cn-ghost sm" href="' + mapLink(c) + '" target="_blank" rel="noopener">Directions</a>' + (c.ph ? '<a class="cn-ghost sm" href="tel:' + esc(String(c.ph).replace(/[^\d+]/g, "")) + '">📞 ' + esc(c.ph) + "</a>" : "") + (isMy ? '<span class="cn-pill green">✓ My centre</span>' : '<button class="cn-ghost sm" data-c="setmy" data-id="' + esc(centreId(c)) + '">Make this my centre</button>') + "</div></div></div>";
        }).join("") + "</div>" + (list.length > S.n ? '<button class="cn-ghost" data-c="more">Show more</button>' : "");
      }
      paint(h);
      S._list = list;
    });
  }
  function freeLine(t) { var f = FREE[t]; if (!f) return ""; return '<div class="cn-free"><div><b>' + f[0] + '</b><span>free medicines</span></div>' + (f[1] ? '<div><b>' + f[1] + '</b><span>free tests</span></div>' : "") + '<div><b>12</b><span>free service packages</span></div><div><b>₹0</b><span>consultation fee</span></div></div><div class="cn-mini">National essential lists for this level of centre; states may add more. Ask the pharmacist if a medicine is out of stock — it must be supplied free.</div>'; }
  function vSvc() {
    var my = DB.my, sc = (my && DB.sched[centreId(my)]) || defaultSched();
    return '<h2 class="cn-h2">12 free service packages at every Ayushman Arogya Mandir</h2><div class="cn-grid">' + PACKAGES.map(function (p) { return '<div class="cn-pk"><span>' + p[0] + "</span><b>" + p[1] + "</b><small>" + p[2] + "</small></div>"; }).join("") + "</div>" +
      '<h2 class="cn-h2">Free medicines and tests</h2><div class="cn-tbl"><table><tr><th>Centre</th><th>Free medicines</th><th>Free tests</th></tr><tr><td>Sub-centre AAM (SHC-AAM)</td><td>106</td><td>14</td></tr><tr><td>Primary Health Centre AAM (PHC-AAM)</td><td>172</td><td>63</td></tr><tr><td>Community Health Centre</td><td>300</td><td>As per state list</td></tr></table></div><div class="cn-mini">Source: Ministry of Health & Family Welfare updates on Ayushman Arogya Mandirs and Parliament replies. States can add more medicines.</div>' +
      '<h2 class="cn-h2">This week at ' + esc(my ? my.name : "your centre") + "</h2>" + schedTable(sc, false) + (my ? "" : '<div class="cn-mini">Choose your centre under "My centre" to see its own schedule.</div>') +
      '<h2 class="cn-h2">Tell us how it went</h2>' + card('<div class="cn-row2"><label>Rating <select id="cn-fbr"><option>5 — Very good</option><option>4 — Good</option><option>3 — Okay</option><option>2 — Poor</option><option>1 — Very poor</option></select></label><label>Issue <select id="cn-fbi"><option>No issue</option><option>Medicine not available</option><option>Test not done</option><option>Staff absent</option><option>Asked to pay money</option><option>Long wait</option><option>Cleanliness</option></select></label></div><textarea id="cn-fbt" rows="2" placeholder="Anything else (optional)"></textarea><button class="cn-btn sm" data-c="fb">Send feedback</button><div class="cn-mini">Services at Arogya Mandirs are free. If anyone asks for money, choose "Asked to pay money" — it goes to the block health office.</div>');
  }
  function defaultSched() { return { Mon: "General OPD · BP & sugar clinic", Tue: "General OPD · Pregnancy check-ups (ANC)", Wed: "Immunisation session · General OPD", Thu: "General OPD · TB & fever tests", Fri: "General OPD · Eye / oral screening", Sat: "Immunisation session · Yoga & wellness", Sun: "Closed (emergency: call 108)", demo: 1 }; }
  function schedTable(sc, edit) { var D = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]; return '<div class="cn-tbl"><table>' + D.map(function (d) { return "<tr><th>" + d + "</th><td>" + (edit ? '<input data-c="sch" data-v="' + d + '" value="' + esc(sc[d] || "") + '">' : esc(sc[d] || "—")) + "</td></tr>"; }).join("") + "</table></div>" + (sc.demo && !edit ? '<div class="cn-mini">Sample week. Each centre sets its own days in the centre dashboard.</div>' : ""); }
  function vToken() {
    var my = DB.my;
    if (!my) return '<div class="cn-empty">First choose your centre under <b>My centre</b>.</div><button class="cn-btn" data-c="tab" data-v="find">Choose my centre</button>';
    var cid = centreId(my), T = iso(today()), mine = DB.tokens.filter(function (t) { return t.cid === cid && t.me && t.date >= T; });
    var waitingBefore = function (t) { return DB.tokens.filter(function (x) { return x.cid === cid && x.date === t.date && x.status === "Waiting" && x.no < t.no; }).length; };
    return '<h2 class="cn-h2">OPD token at ' + esc(my.name) + "</h2>" +
      (mine.length ? mine.map(function (t) { return card('<div class="cn-tok"><div class="cn-tok-n">' + t.no + '</div><div><b>' + esc(t.name) + "</b> · " + fmt(t.date) + " · " + esc(t.reason) + '<div class="cn-mini">Status: <b>' + esc(t.status) + "</b>" + (t.status === "Waiting" && t.date === T ? " · " + waitingBefore(t) + " people before you" : "") + (t.outcome ? " · Outcome: " + esc(t.outcome) : "") + "</div></div></div>"); }).join("") : "") +
      card('<div class="cn-row2"><label>Patient name<input id="cn-tn" placeholder="Name" value="' + esc((S.tokPre || {}).name || "") + '"></label><label>Mobile<input id="cn-tm" type="tel" placeholder="10-digit"></label><label>Day<select id="cn-td"><option value="0">Today</option><option value="1">Tomorrow</option></select></label><label>Reason<select id="cn-tr">' + (S.tokPre ? "<option selected>" + esc(S.tokPre.reason) + "</option>" : "") + '<option>Fever / cough / cold</option><option>BP / sugar check & medicine refill</option><option>Pregnancy check-up</option><option>Child illness</option><option>Vaccination</option><option>Test (blood / urine / sputum)</option><option>Injury / pain</option><option>Other</option></select></label></div><button class="cn-btn" data-c="tok">Get token</button><div class="cn-mini">Bring your ABHA card or any ID, old prescriptions and the MCP card for mothers and children. Emergency? Do not wait — call 108.</div>');
  }

  /* ------------------------------ AAM: centre ------------------------------ */
  function vCentre() {
    var c = DB.centre;
    if (!c) {
      return '<section class="cn-hero alt"><div><div class="cn-eye">For Medical Officers and CHOs</div><h2>Run your Arogya Mandir from one screen</h2><p>Live OPD queue, referrals from your ASHAs, medicine stock and indents, weekly schedule and footfall — on any phone or laptop.</p></div></section>' +
        card('<b>Register your centre</b><div class="cn-mini">Pick it from the facility registry so patients see the verified name. Your choice under "My centre" is used if you have one.</div><div class="cn-row2"><label>Your name & role<input id="cn-cp" placeholder="Dr. … (Medical Officer) / CHO"></label><label>Mobile<input id="cn-cm" type="tel"></label><label>HFR ID (optional)<input id="cn-ch" placeholder="IN27…"></label></div>' + (DB.my ? '<div class="cn-mini">Centre: <b>' + esc(DB.my.name) + "</b> (" + esc(DB.my.d) + ")</div>" : '<div class="cn-mini">First choose the centre under "My centre", or try a ready-made centre.</div>') + '<div class="cn-acts">' + (DB.my ? '<button class="cn-btn" data-c="creg">Register & open dashboard</button>' : "") + '<button class="cn-ghost" data-c="cdemo">Try a ready-made centre</button></div>');
    }
    var cid = centreId(c), T = iso(today());
    var tk = DB.tokens.filter(function (t) { return t.cid === cid && t.date === T; }).sort(function (a, b) { return (b.urgent || 0) - (a.urgent || 0) || a.no - b.no; });
    var waiting = tk.filter(function (t) { return t.status === "Waiting"; }), seen = tk.filter(function (t) { return t.status === "Seen"; });
    var refIn = DB.refs.filter(function (r) { return r.cid === cid; }), refOpen = refIn.filter(function (r) { return r.status !== "Seen"; });
    var st = DB.stock[cid] || STOCK0.map(function (s) { return { n: s[0], u: s[1], q: s[2], min: s[3] }; }); DB.stock[cid] = st;
    var low = st.filter(function (s) { return s.q < s.min; });
    var foot = DB.foot[cid] || {}; var days = []; for (var i = 6; i >= 0; i--) { var d = addDays(-i); days.push([d, (foot[d] || 0) + (d === T ? seen.length : 0)]); }
    var mx = Math.max.apply(null, days.map(function (x) { return x[1]; }).concat([1]));
    return '<div class="cn-row"><div><div class="cn-eye dark">Centre dashboard</div><h2 class="cn-h2 m0">' + esc(c.name) + '</h2><div class="cn-mini">' + esc(TYPES[c.t] || "") + " · " + esc(c.d) + " · " + esc(c.person || "") + (c.demo ? '' : "") + '</div></div><div class="cn-acts"><button class="cn-ghost" data-c="walkin">+ Walk-in patient</button><button class="cn-ghost" data-c="cout">Sign out</button></div></div>' +
      '<div class="cn-kpis">' + kpi(tk.length, "Tokens today") + kpi(waiting.length, "Waiting now", waiting.length > 10 ? "warn" : "") + kpi(seen.length, "Seen today") + kpi(refOpen.length, "ASHA referrals open", refOpen.some(function (r) { return r.sev === 2; }) ? "bad" : "") + kpi(low.length, "Medicines below minimum", low.length ? "warn" : "") + kpi(DB.fb.filter(function (f) { return f.cid === cid; }).length, "Feedback received") + "</div>" +
      '<h2 class="cn-h2">OPD queue — today</h2>' + (waiting.length ? '<div class="cn-tbl"><table><tr><th>Token</th><th>Patient</th><th>Reason</th><th>From</th><th>Mark as seen</th></tr>' + waiting.map(function (t) { return "<tr" + (t.urgent ? ' class="cn-urg"' : "") + "><td><b>" + t.no + "</b></td><td>" + esc(t.name) + "<br><small>" + esc(t.mobile || "") + "</small></td><td>" + esc(t.reason) + (t.note ? "<br><small>" + esc(t.note) + "</small>" : "") + "</td><td>" + (t.ref ? '<span class="cn-pill ' + (t.urgent ? "red" : "amber") + '">ASHA referral' + (t.urgent ? " · urgent" : "") + "</span>" : t.me ? "Online token" : "Walk-in") + '</td><td><select data-c="seen" data-id="' + t.id + '"><option value="">Choose outcome…</option><option>Treated, medicines given</option><option>Tests done</option><option>Teleconsultation with specialist</option><option>Referred to CHC / district hospital</option><option>Admitted / emergency</option></select></td></tr>'; }).join("") + "</table></div>" : '<div class="cn-empty">No one waiting. New online tokens and ASHA referrals appear here automatically.</div>') +
      (seen.length ? '<div class="cn-mini">Seen today: ' + seen.map(function (t) { return esc(t.name) + " (" + esc(t.outcome) + ")"; }).join(" · ") + "</div>" : "") +
      '<h2 class="cn-h2">Referrals from ASHAs</h2>' + (refIn.length ? '<div class="cn-tbl"><table><tr><th>Date</th><th>Patient</th><th>Why referred</th><th>ASHA</th><th>Status</th></tr>' + refIn.slice().reverse().map(function (r) { return "<tr" + (r.sev === 2 && r.status !== "Seen" ? ' class="cn-urg"' : "") + "><td>" + fmt(r.date) + "<br><small>" + esc(r.time || "") + "</small></td><td><b>" + esc(r.pname) + "</b><br><small>" + esc(r.village || "") + "</small></td><td>" + esc(r.notes.join("; ")) + "</td><td>" + esc(r.asha) + "</td><td>" + (r.status === "Seen" ? '<span class="cn-pill green">Seen — ' + esc(r.outcome) + "</span>" : '<span class="cn-pill ' + (r.sev === 2 ? "red" : "amber") + '">' + esc(r.status) + "</span>") + "</td></tr>"; }).join("") + "</table></div>" : '<div class="cn-empty">No referrals yet. When an ASHA finds a danger sign or high BP / sugar, the patient appears here and in the queue.</div>') +
      '<h2 class="cn-h2">Footfall — last 7 days</h2><div class="cn-bars">' + days.map(function (x) { return '<div><i style="height:' + Math.round(x[1] / mx * 90 + 4) + 'px"></i><b>' + x[1] + "</b><span>" + fmt(x[0]) + "</span></div>"; }).join("") + "</div>" + (c.demo ? '' : "") +
      '<h2 class="cn-h2">Medicine & test stock</h2><div class="cn-tbl"><table><tr><th>Item</th><th>In stock</th><th>Minimum</th><th>Update</th></tr>' + st.map(function (s, i) { return "<tr" + (s.q < s.min ? ' class="cn-low"' : "") + "><td>" + esc(s.n) + "</td><td><b>" + s.q + "</b> " + esc(s.u) + (s.q < s.min ? ' <span class="cn-pill red">Low</span>' : "") + "</td><td>" + s.min + '</td><td><input type="number" data-c="stq" data-i="' + i + '" value="' + s.q + '" style="width:90px"></td></tr>'; }).join("") + '</table></div><div class="cn-acts"><button class="cn-btn sm" data-c="indent"' + (low.length ? "" : " disabled") + ">⬇️ Make indent for " + low.length + " low items (CSV)</button></div>" +
      '<h2 class="cn-h2">Weekly schedule (shown to citizens)</h2>' + schedTable(DB.sched[cid] || defaultSched(), true) + '<div class="cn-acts"><button class="cn-btn sm" data-c="schsave">Save schedule</button></div>';
  }

  /* --------------------------------- ASHA --------------------------------- */
  function ashaGate() {
    if (DB.asha) return "";
    return '<section class="cn-hero green"><div><div class="cn-eye">For ASHAs and ANMs</div><h2>Your village, your due list, your referrals</h2><p>See who needs a visit today, record it in two minutes, and send anyone with a danger sign straight into the PHC queue. Works with weak network; records wait and send later.</p></div></section>' +
      card('<b>Sign in as ASHA / ANM</b><div class="cn-row2"><label>Name<input id="cn-an" placeholder="e.g. Savita Kamble"></label><label>Role<select id="cn-ar"><option>ASHA</option><option>ANM</option><option>CHO</option><option>MPW</option></select></label><label>Village / ward<input id="cn-av" placeholder="e.g. Supe"></label><label>Mobile<input id="cn-am" type="tel"></label></div><div class="cn-mini">Linked PHC: ' + (myCentreForAsha() ? "<b>" + esc(myCentreForAsha().name) + "</b>" : "none yet — choose it in the Arogya Mandir module, or try a ready-made village") + '</div><div class="cn-acts"><button class="cn-btn" data-c="areg">Start</button><button class="cn-ghost" data-c="ademo">Try a ready-made village</button></div>');
  }
  function vToday() {
    var g = ashaGate(); if (g) return g;
    var due = dueList(), urgent = due.filter(function (x) { return x.pri === 2; }).length;
    var pend = DB.visits.filter(function (v) { return !v.synced; }).length;
    var ic = { anc: "🤰", hbnc: "👶", vacc: "💉", ncd: "🩺", tb: "🫁", cbac: "📝", fup: "↩️", req: "🙋", fam: "👪" };
    return '<div class="cn-row"><div><div class="cn-eye dark">' + esc(DB.asha.role) + " · " + esc(DB.asha.village) + '</div><h2 class="cn-h2 m0">Namaste, ' + esc(DB.asha.name.split(" ")[0]) + '</h2><div class="cn-mini">PHC: ' + esc((myCentreForAsha() || {}).name || "not linked") + '</div></div><div class="cn-acts"><span class="cn-pill ' + (pend ? "amber" : "green") + '">' + (pend ? pend + (pend === 1 ? " record" : " records") + " waiting to sync" : "All records synced") + "</span>" + (pend ? '<button class="cn-ghost sm" data-c="sync">Sync now</button>' : "") + '<button class="cn-ghost sm" data-c="aout">Sign out</button></div></div>' +
      '<div class="cn-kpis">' + kpi(due.length, "Visits due") + kpi(urgent, "High priority", urgent ? "bad" : "") + kpi(DB.visits.filter(function (v) { return v.date === iso(today()); }).length, "Done today") + kpi(DB.refs.filter(function (r) { return r.status !== "Seen"; }).length, "Referrals open") + "</div>" +
      '<h2 class="cn-h2">Due list</h2>' + (due.length ? '<div class="cn-list">' + due.map(function (x, i) { return '<div class="cn-due p' + x.pri + '"><div class="cn-fac-ic">' + ic[x.kind] + '</div><div class="cn-fac-b"><b>' + esc(x.what) + "</b><div>" + esc(x.p ? x.p.name : "") + " · " + esc(x.h.head) + (x.h.ward ? ", " + esc(x.h.ward) : "") + '</div><div class="cn-mini">' + esc(x.why) + '</div></div><div class="cn-acts">' + (x.pri === 2 ? '<span class="cn-pill red">Priority</span>' : "") + '<button class="cn-btn sm" data-c="visit" data-i="' + i + '">Record visit</button></div></div>'; }).join("") + "</div>" : '<div class="cn-empty">No visits due. Add households under <b>Households</b>.</div>');
  }
  function vVisit() {
    var x = S.visit, k = x.kind === "fup" || x.kind === "req" || x.kind === "cbac" || x.kind === "fam" ? (x.p && x.p.preg ? "anc" : "gen") : x.kind === "vacc" ? "gen" : x.kind;
    var signs = DANGER[k] || DANGER.gen;
    var needBP = ["anc", "ncd", "gen", "tb"].indexOf(k) >= 0 || x.kind === "cbac";
    return '<button class="cn-back" data-c="vback">← Due list</button><h2 class="cn-h2">' + esc(x.what) + "</h2><div class=\"cn-mini\">" + esc(x.p ? x.p.name : "") + " · " + esc(x.h.head) + " · " + esc(x.why) + "</div>" +
      card((needBP ? '<div class="cn-row2"><label>BP (upper)<input id="cv-sys" type="number" placeholder="120"></label><label>BP (lower)<input id="cv-dia" type="number" placeholder="80"></label><label>Blood sugar (mg/dL)<input id="cv-sug" type="number" placeholder="optional"></label><label>Temperature (°F)<input id="cv-tmp" type="number" step="0.1" placeholder="optional"></label></div>' : '<div class="cn-row2"><label>Temperature (°F)<input id="cv-tmp" type="number" step="0.1" placeholder="optional"></label>' + (x.kind === "hbnc" ? '<label>Baby weight (kg)<input id="cv-wt" type="number" step="0.01"></label>' : "") + "</div>") +
        (x.kind === "vacc" ? '<label class="cn-chk"><input type="checkbox" id="cv-vg"> Vaccines given at today\'s session (' + esc(x.what.replace("Vaccines due: ", "")) + ")</label>" : "") +
        (x.kind === "fam" ? '<label class="cn-chk"><input type="checkbox" id="cv-fdone"> It is now done (mark done in the family\'s plan)</label>' : "") +
        (x.kind === "cbac" ? '<div class="cn-mini">Risk checklist: age, tobacco, alcohol, waist, physical activity, family history. Anyone aged 30+ should get BP and sugar checked at the AAM once a year.</div>' : "") +
        '<div class="cn-sub">Danger signs — tick any you see</div><div class="cn-checks">' + signs.map(function (s) { return '<label class="cn-chk"><input type="checkbox" class="cv-sign" value="' + esc(s) + '"> ' + esc(s) + "</label>"; }).join("") + "</div>" +
        '<label class="cn-lab">Notes<textarea id="cv-note" rows="2" placeholder="Advice given, medicines checked, family concerns"></textarea></label>' +
        '<div class="cn-acts"><button class="cn-btn" data-c="vsave">Save visit & check</button></div>') + '<div id="cv-out"></div>';
  }
  function vHH() {
    var g = ashaGate(); if (g) return g;
    var hh = DB.hh || [];
    return '<div class="cn-row"><h2 class="cn-h2 m0">Household register (' + hh.length + ")</h2><button class=\"cn-btn sm\" data-c=\"hhnew\">+ Add household</button></div>" +
      (S.hhEdit ? hhForm() : "") +
      '<div class="cn-list">' + hh.map(function (h) { return '<div class="cn-card"><div class="cn-row"><div><b>' + esc(h.head) + "</b> · " + esc(h.ward || "") + (h.demo ? '' : "") + '<div class="cn-mini">' + esc(h.mobile || "") + '</div>' + hhRisk(h) + '</div><button class="cn-ghost sm" data-c="mnew" data-id="' + h.id + '">+ Member</button></div><div class="cn-tags">' + h.m.map(function (p) { return '<span class="cn-pill ' + (p.preg ? "violet" : p.newborn || p.dob ? "blue" : p.ncd || p.tb ? "amber" : "") + '">' + esc(p.name) + (p.age ? ", " + p.age : p.dob ? ", " + Math.floor(daysBetween(p.dob, iso(today())) / 30.4) + " mo" : "") + (p.preg ? " · pregnant" : "") + (p.ncd ? " · BP/sugar" : "") + (p.tb ? " · TB" : "") + "</span>"; }).join("") + "</div>" + (S.mEdit === h.id ? memberForm(h.id) : "") + "</div>"; }).join("") + "</div>";
  }
  var HHQ = [["water", "Drinking water", ["Tap at home", "Public tap / stand-post", "Hand pump / tube well", "Open well", "River / pond", "Tanker"]], ["toilet", "Toilet", ["Own toilet", "Shared / community toilet", "No toilet (open)"]], ["fuel", "Cooking fuel", ["LPG", "Wood / dung cakes", "Kerosene", "Biogas", "Electric"]], ["ration", "Ration card", ["Antyodaya (AAY)", "Priority household (PHH)", "Other / APL", "None"]], ["pmjay", "Ayushman (PM-JAY) card", ["Yes, all eligible members", "Some members", "No"]], ["house", "House", ["Pucca", "Semi-pucca", "Kutcha"]]];
  function hhForm() { return card('<b>New household — survey</b><div class="cn-row2"><label>Head of family<input id="hh-h"></label><label>Ward / hamlet<input id="hh-w"></label><label>Mobile<input id="hh-m" type="tel"></label>' + HHQ.map(function (q) { return "<label>" + q[1] + '<select id="hh-' + q[0] + '"><option value="">—</option>' + q[2].map(function (o) { return "<option>" + o + "</option>"; }).join("") + "</select></label>"; }).join("") + '</div><div class="cn-mini">Unsafe water, no toilet or wood smoke raise the risk of diarrhoea, worms and lung disease; households without a ration card or PM-JAY card can be helped to apply.</div><div class="cn-acts"><button class="cn-btn sm" data-c="hhsave">Save</button><button class="cn-ghost sm" data-c="hhcancel">Cancel</button></div>'); }
  function hhRisk(h) { var r = []; if (/River|Open well|Tanker/.test(h.water || "")) r.push("Unsafe water"); if (/No toilet/.test(h.toilet || "")) r.push("No toilet"); if (/Wood|Kerosene/.test(h.fuel || "")) r.push("Indoor smoke"); if (h.ration === "None") r.push("No ration card"); if (h.pmjay === "No") r.push("No PM-JAY card"); if (h.house === "Kutcha") r.push("Kutcha house"); return r.length ? '<div class="cn-tags">' + r.map(function (x) { return '<span class="cn-pill amber">' + x + "</span>"; }).join("") + "</div>" : (h.water ? '<div class="cn-mini">Survey done · no household risk flags</div>' : ""); }
  function memberForm(hid) { return '<div class="cn-sub">Add member</div><div class="cn-row2"><label>Name<input id="mm-n"></label><label>Sex<select id="mm-s"><option>F</option><option>M</option><option>Other</option></select></label><label>Age (years)<input id="mm-a" type="number"></label><label>Or date of birth (child)<input id="mm-d" type="date"></label><label>Condition<select id="mm-c"><option value="">None</option><option value="preg">Pregnant</option><option value="newborn">Mother of newborn</option><option value="ncd">BP / sugar patient</option><option value="tb">On TB treatment</option></select></label><label>LMP / delivery / start date<input id="mm-x" type="date"></label></div><div class="cn-acts"><button class="cn-btn sm" data-c="msave" data-id="' + hid + '">Save member</button></div>'; }
  function vRefs() {
    var g = ashaGate(); if (g) return g;
    var r = DB.refs.slice().reverse();
    return '<h2 class="cn-h2">My referrals to the PHC</h2>' + (r.length ? '<div class="cn-tbl"><table><tr><th>Date</th><th>Patient</th><th>Reason</th><th>PHC status</th><th>Follow-up</th></tr>' + r.map(function (x) { return "<tr><td>" + fmt(x.date) + "</td><td><b>" + esc(x.pname) + "</b></td><td>" + esc(x.notes.join("; ")) + "</td><td>" + (x.status === "Seen" ? '<span class="cn-pill green">Seen: ' + esc(x.outcome) + "</span>" : '<span class="cn-pill amber">' + esc(x.status) + "</span>") + "</td><td>" + (x.follow ? (x.fdone ? "Done" : "Visit on " + fmt(x.follow)) : "—") + "</td></tr>"; }).join("") + "</table></div>" : '<div class="cn-empty">No referrals yet. When a visit finds a danger sign or high BP / sugar, use "Refer to PHC".</div>') +
      '<div class="cn-mini">The loop: you refer → the patient appears in the PHC queue → the doctor records the outcome → it shows here and a follow-up visit is added to your due list.</div>';
  }
  function vWork() {
    var g = ashaGate(); if (g) return g;
    var m = iso(today()).slice(0, 7), V = DB.visits.filter(function (v) { return v.date.slice(0, 7) === m; });
    var by = {}; V.forEach(function (v) { by[v.kind] = (by[v.kind] || 0) + 1; });
    var L = { fam: "Family-plan follow-ups", anc: "Pregnancy visits", hbnc: "Newborn home visits", vacc: "Children vaccinated / mobilised", ncd: "BP / sugar follow-ups", tb: "TB treatment support", cbac: "NCD risk screenings", fup: "Follow-ups after referral", req: "Visits on citizen request" };
    var refs = DB.refs.filter(function (r) { return r.date.slice(0, 7) === m; });
    return '<h2 class="cn-h2">My month — ' + new Date().toLocaleDateString("en-IN", { month: "long", year: "numeric" }) + '</h2><div class="cn-kpis">' + kpi(V.length, "Visits recorded") + kpi(refs.length, "Referrals made") + kpi(refs.filter(function (r) { return r.status === "Seen"; }).length, "Referrals completed") + "</div>" +
      '<div class="cn-tbl"><table><tr><th>Activity</th><th>Count this month</th></tr>' + Object.keys(L).map(function (k) { return "<tr><td>" + L[k] + "</td><td><b>" + (by[k] || 0) + "</b></td></tr>"; }).join("") + '</table></div><div class="cn-mini">Use this as your activity record for the monthly claim. Incentive amounts differ by state and are set by the state NHM, so they are not calculated here.</div><div class="cn-acts"><button class="cn-ghost" data-c="wcsv">⬇️ Download month (CSV)</button></div>';
  }
  function vAsk() {
    return '<section class="cn-hero green"><div><div class="cn-eye">For citizens</div><h2>Ask your ASHA to visit your home</h2><p>For a pregnant woman, a newborn, an elderly or bed-ridden person, or anyone who needs a BP / sugar check. The request appears in your ASHA\'s due list.</p></div></section>' +
      card('<div class="cn-row2"><label>Your name<input id="rq-n"></label><label>Mobile<input id="rq-m" type="tel"></label><label>Village / ward<input id="rq-p"></label><label>Reason<select id="rq-r"><option>Pregnancy check</option><option>Newborn care</option><option>Child vaccination</option><option>Elderly / bed-ridden care</option><option>BP / sugar check</option><option>Other</option></select></label></div><button class="cn-btn" data-c="rq">Send request</button><div class="cn-mini">Emergency (heavy bleeding, fits, unconscious, breathing trouble)? Do not wait — call 108 now.</div>') +
      (DB.reqs.length ? '<h2 class="cn-h2">Requests sent</h2><div class="cn-tbl"><table><tr><th>Name</th><th>Reason</th><th>Status</th></tr>' + DB.reqs.slice().reverse().map(function (q) { return "<tr><td>" + esc(q.name) + "</td><td>" + esc(q.reason) + "</td><td>" + (q.done ? '<span class="cn-pill green">Visited</span>' : '<span class="cn-pill amber">With ASHA</span>') + "</td></tr>"; }).join("") + "</table></div>" : "");
  }

  /* ===================== FAMILY HEALTH PLAN (citizen) ===================== */
  // A family fills one form; every member gets a dated plan of free check-ups, tests, vaccines and medicines.
  // Schedules: UIP (vaccines, vitamin A), PMSMA (9th of every month), JSSK (free delivery), National Deworming Day
  // (10 Feb & 10 Aug, ages 1-19), weekly IFA (WIFS) for 10-19, NP-NCD screening from age 30.
  var RELS = ["Self", "Wife", "Husband", "Son", "Daughter", "Mother", "Father", "Daughter-in-law", "Grandchild", "Other"];
  var VDONE = [["", "None yet"], ["Birth", "Birth doses"], ["6 weeks", "Up to 6 weeks"], ["10 weeks", "Up to 10 weeks"], ["14 weeks", "Up to 14 weeks"], ["9 months", "Up to 9 months"], ["16 months", "Up to 16–24 months"], ["5 years", "Up to 5 years"], ["10 years", "Up to 10 years"], ["16 years", "All, up to 16 years"]];
  var VFULL = VACC.concat([["5 years", 1825], ["10 years", 3650], ["16 years", 5840]]);
  var VNAME2 = { "5 years": "DPT booster-2", "10 years": "Td (tetanus-diphtheria)", "16 years": "Td (tetanus-diphtheria)" };
  function FD() { if (!DB.famDraft) DB.famDraft = DB.fam ? JSON.parse(JSON.stringify(DB.fam)) : { head: "", mobile: "", village: "", district: "", state: curState(), members: [], done: {} }; return DB.famDraft; }
  function ageYears(m) { if (m.dob) return daysBetween(m.dob, iso(today())) / 365.25; return +m.age || 0; }
  function ageText(m) { if (m.dob) { var d = daysBetween(m.dob, iso(today())); return d < 60 ? d + " days" : d < 730 ? Math.floor(d / 30.4) + " months" : Math.floor(d / 365.25) + " years"; } return (m.age || "?") + " years"; }
  function nextDayOfMonth(day, from) { var d = from ? new Date(from + "T00:00:00") : today(); var x = new Date(d.getFullYear(), d.getMonth(), day); if (x < d) x = new Date(d.getFullYear(), d.getMonth() + 1, day); return iso(x); }
  function nextDeworm() { var t = today(), y = t.getFullYear(), c = [new Date(y, 1, 10), new Date(y, 7, 10), new Date(y + 1, 1, 10)]; for (var i = 0; i < c.length; i++) if (c[i] >= t) return iso(c[i]); }
  function planFor(m, famDone) {
    var T = iso(today()), out = [], ay = ageYears(m), F = m.sex === "F", add = function (o) { o.mid = m.id; o.who = m.name; out.push(o); };
    var done = function (k) { return famDone[m.id + ":" + k]; };
    if (!m.abha) add({ k: "abha", t: "Make ABHA health ID", d: null, w: "Arogya Mandir / ASHA / online", why: "One ID links all reports and prescriptions, at any hospital.", kind: "id" });
    if (m.preg && m.preg.lmp) {
      var L = m.preg.lmp, wk = Math.floor(daysBetween(L, T) / 7), edd = addDays(280, L), had = +m.preg.anc || 0;
      if (wk <= 42) {
        [[84, "Pregnancy check-up 1 (by week 12)"], [140, "Pregnancy check-up 2 (weeks 14–26)"], [210, "Pregnancy check-up 3 (weeks 28–34)"], [252, "Pregnancy check-up 4 (week 36 onwards)"]].forEach(function (a, i) { if (i >= had) add({ k: "anc" + (i + 1), t: a[1], d: addDays(a[0], L), w: "Arogya Mandir / PHC", why: "BP, weight, haemoglobin, urine, sugar, blood group, HIV & syphilis tests; baby's growth. All free.", kind: "anc" }); });
        if (wk >= 12 && wk < 40) add({ k: "pmsma" + nextDayOfMonth(9).slice(0, 7), t: "Free specialist check-up (PMSMA)", d: nextDayOfMonth(9), w: "PMSMA clinic at PHC / CHC / district hospital", why: "Free check-up by a doctor or gynaecologist with tests and ultrasound on the 9th of every month, for women in the 2nd and 3rd trimester.", kind: "anc" });
        var td1 = done("td1"); add({ k: "td1", t: "Td injection, dose 1", d: had ? T : addDays(84, L) < T ? T : addDays(84, L), w: "Arogya Mandir / immunisation session", why: "Protects mother and newborn from tetanus. (One booster only, if vaccinated in a pregnancy within the last 3 years.)", kind: "vacc" });
        add({ k: "td2", t: "Td injection, dose 2", d: addDays(28, td1 || (addDays(84, L) < T ? T : addDays(84, L))), w: "Arogya Mandir / immunisation session", why: "Four weeks after dose 1.", kind: "vacc" });
        if (wk >= 14) add({ k: "ifa", t: "Iron (IFA) tablet daily + calcium", d: null, w: "Free at Arogya Mandir", why: "Daily IFA for at least 180 days from week 14, and calcium twice a day, to prevent anaemia.", kind: "med" });
        add({ k: "usg", t: "Ultrasound scan" + (wk > 22 ? " (if not done yet)" : ""), d: addDays(140, L) < T && wk > 26 ? T : addDays(140, L), w: "PMSMA clinic / CHC", why: "Usually once in the 2nd trimester (weeks 18–22).", kind: "test" });
        add({ k: "birthplan", t: "Plan the hospital delivery", d: addDays(224, L), w: "Nearest delivery point (PHC 24x7 / CHC / district hospital)", why: "Expected delivery " + fmt(edd) + ". Delivery, medicines, tests, food, blood and transport are free in government hospitals (JSSK).", kind: "plan" });
      }
    }
    if (m.delivered) {
      var dd = daysBetween(m.delivered, T);
      if (dd <= 42) { [3, 7, 14, 21, 28, 42].forEach(function (n) { add({ k: "pnc" + n, t: "Home visit after delivery (day " + n + ")", d: addDays(n, m.delivered), w: "At home — ASHA", why: "Mother's bleeding, fever, BP, breastfeeding; baby's weight, warmth, cord, jaundice.", kind: "visit" }); }); add({ k: "fp", t: "Family planning advice", d: addDays(42, m.delivered), w: "Arogya Mandir", why: "Free spacing methods; choose what suits you.", kind: "plan" }); }
    }
    if (m.dob && ay < 17) {
      var vd = m.vaccUpTo || "", idx = VFULL.map(function (v) { return v[0]; }).indexOf(vd);
      VFULL.forEach(function (v, i) { if (i > idx) { var due = addDays(v[1], m.dob); var ahead = daysBetween(T, due); if ((ahead <= 365 && ahead >= -730) || i === idx + 1) add({ k: "v-" + v[0], t: "Vaccines: " + v[0], d: due, w: "Immunisation session (Arogya Mandir / Anganwadi)", why: (VACC_NAMES[v[0]] || VNAME2[v[0]]) + ". Free. Bring the MCP card.", kind: "vacc" }); } });
      if (ay >= 0.7 && ay < 5) { var ad = daysBetween(m.dob, T), nx = ad < 270 ? 270 : 270 + Math.ceil((ad - 270) / 182) * 182; add({ k: "vita" + addDays(nx, m.dob).slice(0, 7), t: "Vitamin A dose", d: addDays(nx, m.dob), w: "Immunisation session", why: "Every 6 months from 9 months to 5 years.", kind: "med" }); }
      if (ay < 6) add({ k: "growth", t: "Weight & growth check every month", d: null, w: "Anganwadi", why: "Catches under-nutrition early; free take-home ration where eligible.", kind: "test" });
      if (ay >= 1) add({ k: "deworm" + nextDeworm(), t: "Deworming tablet (National Deworming Day)", d: nextDeworm(), w: "School / Anganwadi", why: "Albendazole for ages 1–19 on 10 February and 10 August.", kind: "med" });
    }
    if (ay >= 10 && ay < 20) {
      add({ k: "wifs", t: "Weekly iron tablet (blue)", d: null, w: "School / Arogya Mandir", why: "One IFA tablet every week for ages 10–19 to prevent anaemia.", kind: "med" });
      if (!m.dob && ay < 20) add({ k: "deworm" + nextDeworm(), t: "Deworming tablet (National Deworming Day)", d: nextDeworm(), w: "School / Arogya Mandir", why: "Albendazole for ages 1–19 on 10 February and 10 August.", kind: "med" });
      if (F && ay >= 13 && ay < 16) add({ k: "hpv", t: "HPV vaccine (cervical cancer)", d: null, w: "Ask at Arogya Mandir / school", why: "Free for girls in the government campaign age group; ask your ANM.", kind: "vacc" });
    }
    if (F && ay >= 20 && ay < 50 && !m.preg) add({ k: "wifa", t: "Weekly iron tablet", d: null, w: "Free at Arogya Mandir", why: "Weekly IFA for women 20–49 who are not pregnant or breastfeeding.", kind: "med" });
    if (ay >= 30) add({ k: "ncd" + T.slice(0, 4), t: "Free screening: BP, sugar, mouth" + (F ? ", breast & cervix" : "") + " cancer", d: done("ncd" + T.slice(0, 4)) ? null : T, w: "Arogya Mandir", why: "Everyone aged 30+ is screened free. Repeat as the CHO advises (BP and sugar usually yearly).", kind: "test" });
    if (m.bp) add({ k: "bp" + T.slice(0, 7), t: "Monthly BP check + free BP medicines", d: nextDayOfMonth(+(m.refill || 5)), w: "Arogya Mandir", why: "Take medicines every day, even when you feel well. Target below 140/90.", kind: "med" });
    if (m.dm) { add({ k: "dm" + T.slice(0, 7), t: "Monthly sugar check + free diabetes medicines", d: nextDayOfMonth(+(m.refill || 5)), w: "Arogya Mandir", why: "Fasting sugar, medicines refill, foot check.", kind: "med" }); add({ k: "eye" + T.slice(0, 4), t: "Yearly eye check (diabetic retina)", d: addDays(30), w: "CHC / district hospital eye clinic", why: "Diabetes can damage eyesight without early signs.", kind: "test" }); }
    if (m.tb) add({ k: "tb" + T.slice(0, 7), t: "TB: monthly check, weight and medicines", d: nextDayOfMonth(15), w: "Arogya Mandir / PHC", why: "Free daily medicines for the full course; nutrition support through Ni-kshay. Never stop early.", kind: "med" });
    if (m.tob) add({ k: "quit", t: "Quit tobacco — free support", d: null, w: "Arogya Mandir / tobacco cessation centre", why: "Counselling and medicines; ask the CHO. The quit-line number is printed on every tobacco pack.", kind: "plan" });
    if (ay >= 60) add({ k: "eld" + T.slice(0, 4), t: "Yearly elderly check: eyes (cataract), hearing, memory, falls", d: addDays(30), w: "Arogya Mandir / geriatric clinic at district hospital", why: "Free cataract surgery and spectacles under the national blindness programme.", kind: "test" });
    if (m.bed) add({ k: "pall" + T.slice(0, 7), t: "Home visit for bed-ridden care", d: nextDayOfMonth(20), w: "At home — ASHA / ANM", why: "Pressure sores, pain relief, help for the carer.", kind: "visit" });
    out.forEach(function (o) {
      var key = m.id + ":" + o.k; o.key = key;
      if (famDone[key]) o.st = "done"; else if (!o.d) o.st = "ongoing"; else { var dl = daysBetween(T, o.d); o.st = dl < 0 ? "over" : dl <= 14 ? "due" : "later"; o.dl = dl; }
    });
    return out;
  }
  function famPlan() { var f = DB.fam, all = []; f.members.forEach(function (m) { all = all.concat(planFor(m, f.done)); }); return all; }
  function vPlan() {
    if (!DB.fam) S.famEdit = true;
    if (S.famEdit) return vFamForm();
    var f = DB.fam, all = famPlan(), sel = S.fm || "";
    var list = all.filter(function (o) { return !sel || o.mid === sel; });
    var g = function (st) { return list.filter(function (o) { return o.st === st; }).sort(function (a, b) { return (a.d || "") < (b.d || "") ? -1 : 1; }); };
    var over = g("over"), due = g("due"), later = g("later"), on = g("ongoing"), dn = g("done");
    var risky = f.members.filter(function (m) { return m.preg || (m.delivered && daysBetween(m.delivered, iso(today())) <= 42); }), nb = f.members.filter(function (m) { return m.dob && daysBetween(m.dob, iso(today())) <= 60; });
    var ic = { anc: "🤰", vacc: "💉", med: "💊", test: "🧪", visit: "🏠", plan: "📝", id: "🆔" };
    var item = function (o) { return '<div class="cn-plan ' + o.st + '"><div class="cn-fac-ic">' + ic[o.kind] + '</div><div class="cn-fac-b"><div class="cn-mini"><b>' + esc(o.who) + "</b></div><b>" + esc(o.t) + '</b><div class="cn-mini">' + (o.d ? "📅 " + fmt(o.d) + (o.st === "over" ? " · overdue by " + (-o.dl) + " days" : o.st === "due" ? (o.dl === 0 ? " · today" : " · in " + o.dl + " days") : "") + " · " : "") + "📍 " + esc(o.w) + ' · <span class="cn-pill green">Free</span></div><div class="cn-mini">' + esc(o.why) + '</div></div><div class="cn-acts">' + (o.st === "done" ? '<span class="cn-pill green">✓ Done ' + fmt(f.done[o.key]) + '</span><button class="cn-ghost sm" data-c="pundo" data-id="' + esc(o.key) + '">Undo</button>' : '<button class="cn-btn sm" data-c="pdone" data-id="' + esc(o.key) + '">✓ Done</button>' + (o.kind === "visit" ? '<button class="cn-ghost sm" data-c="pasha" data-id="' + esc(o.key) + '">Ask ASHA</button>' : '<button class="cn-ghost sm" data-c="ptok" data-id="' + esc(o.key) + '">Get token</button>') + (o.d ? '<button class="cn-ghost sm" data-c="pics" data-id="' + esc(o.key) + '">📅 Remind</button>' : "")) + "</div></div>"; };
    var sec = function (t, arr, sub) { return arr.length ? '<h2 class="cn-h2">' + t + ' <span class="cn-mini">(' + arr.length + ")</span></h2>" + (sub ? '<div class="cn-mini">' + sub + "</div>" : "") + '<div class="cn-plist">' + arr.map(item).join("") + "</div>" : ""; };
    S._plan = all;
    return '<section class="cn-hero"><div><div class="cn-eye">Family health plan</div><h2>' + esc(f.head ? f.head + "'s family" : "My family") + '</h2><p>' + f.members.length + " members · " + esc([f.village, f.district].filter(Boolean).join(", ")) + (DB.my ? " · Centre: " + esc(DB.my.name) : "") + '. Every item here is free at government centres.</p></div></section>' +
      '<div class="cn-kpis">' + kpi(over.length, "Overdue", over.length ? "bad" : "") + kpi(due.length, "Due in next 14 days", due.length ? "warn" : "") + kpi(later.length, "Coming up") + kpi(on.length, "Ongoing care & to-do") + kpi(dn.length, "Done") + "</div>" +
      (DB.my ? "" : '<div class="cn-alert amber">Choose your nearest Arogya Mandir under <b>My centre</b> so tokens and reminders go to the right place. <button class="cn-ghost sm" data-c="tab" data-v="find">Choose now</button></div>') +
      (risky.length || nb.length ? '<div class="cn-alert red"><b>Go to hospital or call 108 at once</b> ' + (risky.length ? "if " + esc(risky.map(function (m) { return m.name; }).join(" / ")) + " has bleeding, fits, severe headache or blurred vision, high fever, baby moving less, or swelling of face or hands. " : "") + (nb.length ? "If " + esc(nb.map(function (m) { return m.name; }).join(" / ")) + " (newborn) is not feeding, breathing fast, too cold or too hot, or has yellow palms / soles." : "") + "</div>" : "") +
      '<div class="cn-chips"><button class="cn-chip' + (!sel ? " on" : "") + '" data-c="fm" data-v="">Whole family</button>' + f.members.map(function (m) { var n = all.filter(function (o) { return o.mid === m.id && (o.st === "over" || o.st === "due"); }).length; return '<button class="cn-chip' + (sel === m.id ? " on" : "") + '" data-c="fm" data-v="' + m.id + '">' + esc(m.name) + " · " + esc(ageText(m)) + (n ? ' <span class="cn-dot">' + n + "</span>" : "") + "</button>"; }).join("") + "</div>" +
      sec("Overdue", over, "Please do these first. Tap \"Get token\" or ask your ASHA.") + sec("Due in the next 14 days", due) + sec("Ongoing care & to-do", on) + sec("Coming up", later.slice(0, 12), later.length > 12 ? "Showing the next 12." : "") + sec("Done", dn) +
      '<div class="cn-acts"><button class="cn-ghost" data-c="fedit">✏️ Edit family</button><button class="cn-ghost" data-c="fprint">🖨️ Print family health card</button></div>' +
      '<div class="cn-mini">Plans follow national schedules (Universal Immunisation Programme, PMSMA, JSSK, National Deworming Day, weekly IFA, NP-NCD screening). Your doctor or ANM may advise differently — follow their advice.</div>';
  }
  function vFamForm() {
    var f = FD(), st = S.fs || 0, rel = function (v) { return RELS.map(function (r) { return "<option" + (r === v ? " selected" : "") + ">" + r + "</option>"; }).join(""); };
    var steps = '<div class="cn-obsteps">' + ["Your family", "Members & health", "Your plan"].map(function (t, i) { return '<span class="' + (i === st ? "on" : i < st ? "done" : "") + '">' + (i < st ? "✓" : i + 1) + "</span><small>" + t + "</small>"; }).join("") + "</div>";
    var body = "";
    if (st === 0) body = '<h2 class="cn-h2">Make a free health plan for your whole family</h2><div class="cn-mini">2 minutes. We list every free check-up, test, vaccine and medicine each person needs, with dates, at your nearest Arogya Mandir.</div><div class="cn-row2"><label>Head of family<input data-fp="head" value="' + esc(f.head) + '"></label><label>Mobile (for reminders)<input data-fp="mobile" type="tel" value="' + esc(f.mobile) + '"></label><label>Village / ward<input data-fp="village" value="' + esc(f.village) + '"></label><label>District<input data-fp="district" value="' + esc(f.district) + '"></label></div>' +
      '<div class="cn-mini">Nearest centre: ' + (DB.my ? "<b>" + esc(DB.my.name) + "</b>" : 'not chosen — <a data-c="tab" data-v="find" style="cursor:pointer;text-decoration:underline">choose it</a> (you can do it later)') + "</div>";
    if (st === 1) {
      var E = S.mEditF;
      body = '<h2 class="cn-h2">Who lives in your home?</h2><div class="cn-mini">Add everyone, including babies and elders. Tick health conditions so the plan includes them.</div>' +
        '<div class="cn-plist">' + f.members.map(function (m) { return '<div class="cn-fac"><div class="cn-fac-ic">' + (m.preg ? "🤰" : ageYears(m) < 5 ? "👶" : ageYears(m) < 18 ? "🧒" : ageYears(m) >= 60 ? "🧓" : m.sex === "F" ? "👩" : "👨") + '</div><div class="cn-fac-b"><b>' + esc(m.name) + "</b> · " + esc(m.rel) + " · " + esc(ageText(m)) + '<div class="cn-tags">' + [m.preg && "Pregnant", m.delivered && "Recently delivered", m.bp && "BP", m.dm && "Diabetes", m.tb && "TB treatment", m.tob && "Tobacco", m.bed && "Bed-ridden", m.abha && "Has ABHA"].filter(Boolean).map(function (x) { return '<span class="cn-pill">' + x + "</span>"; }).join("") + '</div></div><div class="cn-acts"><button class="cn-ghost sm" data-c="medit" data-id="' + m.id + '">Edit</button><button class="cn-ghost sm" data-c="mdel" data-id="' + m.id + '">Remove</button></div></div>'; }).join("") + "</div>" +
        (E ? memberFormF(E === "new" ? null : f.members.filter(function (m) { return m.id === E; })[0]) : '<button class="cn-btn sm" data-c="madd">+ Add a family member</button>');
    }
    if (st === 2) { DB.fam = JSON.parse(JSON.stringify(f)); var all = famPlan(); body = '<h2 class="cn-h2">Your family plan is ready</h2><div class="cn-tbl"><table><tr><th>Member</th><th>Overdue</th><th>Due in 14 days</th><th>Ongoing</th><th>Later</th></tr>' + f.members.map(function (m) { var a = all.filter(function (o) { return o.mid === m.id; }), c = function (s) { return a.filter(function (o) { return o.st === s; }).length; }; return "<tr><td><b>" + esc(m.name) + "</b> (" + esc(ageText(m)) + ")</td><td>" + c("over") + "</td><td>" + c("due") + "</td><td>" + c("ongoing") + "</td><td>" + c("later") + "</td></tr>"; }).join("") + "</table></div>"; }
    var nav = '<div class="cn-rnav">' + (st > 0 ? '<button class="cn-ghost" data-c="fback">← Back</button>' : "<span></span>") + (st < 2 ? '<button class="cn-btn" data-c="fnext">' + (st === 1 ? "Make my plan →" : "Next →") + "</button>" : '<button class="cn-btn" data-c="fdone">Open my family plan →</button>') + "</div>";
    return '<div class="cn-ob">' + steps + '<div class="cn-card">' + body + nav + "</div></div>";
  }
  function memberFormF(m) {
    m = m || { id: "", name: "", rel: FD().members.length ? "Other" : "Self", sex: "F", age: "", dob: "" };
    var chk = function (k, t) { return '<label class="cn-chk"><input type="checkbox" id="mf-' + k + '"' + (m[k] ? " checked" : "") + "> " + t + "</label>"; };
    return '<div class="cn-card cn-mf"><b>' + (m.id ? "Edit " + esc(m.name) : "New family member") + '</b><div class="cn-row2"><label>Name<input id="mf-name" value="' + esc(m.name) + '"></label><label>Relation<select id="mf-rel">' + RELS.map(function (r) { return "<option" + (r === m.rel ? " selected" : "") + ">" + r + "</option>"; }).join("") + '</select></label><label>Sex<select id="mf-sex"><option value="F"' + (m.sex === "F" ? " selected" : "") + '>Female</option><option value="M"' + (m.sex === "M" ? " selected" : "") + '>Male</option><option value="O"' + (m.sex === "O" ? " selected" : "") + '>Other</option></select></label><label>Age in years<input id="mf-age" type="number" min="0" max="110" value="' + esc(m.age || "") + '"></label><label>or date of birth (for children)<input id="mf-dob" type="date" value="' + esc(m.dob || "") + '"></label><label>Vaccines given so far (children)<select id="mf-vacc">' + VDONE.map(function (v) { return '<option value="' + v[0] + '"' + ((m.vaccUpTo || "") === v[0] ? " selected" : "") + ">" + v[1] + "</option>"; }).join("") + "</select></label></div>" +
      '<div class="cn-sub">Health (tick what applies)</div><div class="cn-checks">' + chk("pregC", "Pregnant") + chk("delC", "Delivered in the last 6 weeks") + chk("bp", "High BP") + chk("dm", "Diabetes (sugar)") + chk("tb", "On TB treatment") + chk("tob", "Uses tobacco") + chk("bed", "Bed-ridden / needs care at home") + chk("abha", "Already has ABHA ID") + "</div>" +
      '<div class="cn-row2"><label>If pregnant: first day of last period<input id="mf-lmp" type="date" value="' + esc(m.preg ? m.preg.lmp : "") + '"></label><label>If pregnant: check-ups done so far<select id="mf-anc">' + [0, 1, 2, 3, 4].map(function (n) { return "<option" + ((m.preg && +m.preg.anc === n) ? " selected" : "") + ">" + n + "</option>"; }).join("") + '</select></label><label>If delivered: date of delivery<input id="mf-del" type="date" value="' + esc(m.delivered || "") + '"></label><label>BP / sugar medicine refill day (date of month)<input id="mf-refill" type="number" min="1" max="28" value="' + esc(m.refill || 5) + '"></label></div>' +
      '<div class="cn-acts"><button class="cn-btn sm" data-c="msavef" data-id="' + esc(m.id) + '">Save member</button><button class="cn-ghost sm" data-c="mcancel">Cancel</button></div><div class="cn-mini">A newborn? Add the baby too, with date of birth, so the vaccine dates appear.</div></div>';
  }
  function famClick(a, t, id, v) {
    var f;
    if (a === "fnext") { f = FD(); if ((S.fs || 0) === 1 && !f.members.length) { toast("Add at least one family member."); return true; } S.fs = (S.fs || 0) + 1; save(); render(); top(); return true; }
    if (a === "fback") { S.fs = Math.max(0, (S.fs || 0) - 1); render(); top(); return true; }
    if (a === "fdone") { DB.fam = JSON.parse(JSON.stringify(FD())); DB.famDraft = null; S.famEdit = false; S.fs = 0; save(); render(); top(); toast("Your family plan is ready."); return true; }
    if (a === "fedit") { DB.famDraft = JSON.parse(JSON.stringify(DB.fam)); S.famEdit = true; S.fs = 1; render(); top(); return true; }
    if (a === "madd") { S.mEditF = "new"; render(); return true; }
    if (a === "mcancel") { S.mEditF = null; render(); return true; }
    if (a === "medit") { S.mEditF = id; render(); return true; }
    if (a === "mdel") { f = FD(); f.members = f.members.filter(function (m) { return m.id !== id; }); save(); render(); return true; }
    if (a === "msavef") {
      var g = function (k) { var e = document.getElementById("mf-" + k); return e ? (e.type === "checkbox" ? e.checked : String(e.value).trim()) : ""; };
      if (!g("name")) { toast("Please write the name."); return true; }
      if (!g("age") && !g("dob")) { toast("Please give age or date of birth."); return true; }
      if (g("pregC") && !g("lmp")) { toast("For pregnancy, give the first day of the last period (an estimate is fine)."); return true; }
      if (g("delC") && !g("del")) { toast("Please give the date of delivery."); return true; }
      f = FD(); var m = { id: id || uid("fm"), name: g("name"), rel: g("rel"), sex: g("sex"), age: g("age") ? +g("age") : "", dob: g("dob"), vaccUpTo: g("vacc"), bp: g("bp"), dm: g("dm"), tb: g("tb"), tob: g("tob"), bed: g("bed"), abha: g("abha"), refill: +g("refill") || 5 };
      if (g("pregC")) m.preg = { lmp: g("lmp"), anc: +g("anc") || 0 }; if (g("delC")) m.delivered = g("del");
      if (m.dob && !m.age) m.age = Math.floor(ageYears(m));
      var i = f.members.map(function (x) { return x.id; }).indexOf(m.id); if (i >= 0) f.members[i] = m; else f.members.push(m);
      S.mEditF = null; save(); render(); toast("Saved."); return true;
    }
    if (a === "fm") { S.fm = v; render(); return true; }
    var o = (S._plan || []).filter(function (x) { return x.key === id; })[0];
    if (a === "pdone") { DB.fam.done[id] = iso(today()); if (/:abha$/.test(id)) DB.fam.members.forEach(function (m) { if (id.indexOf(m.id + ":") === 0) m.abha = true; }); save(); render(); toast("Marked done."); return true; }
    if (a === "pundo") { delete DB.fam.done[id]; save(); render(); return true; }
    if (a === "ptok" && o) { if (!DB.my) { S.tab = "find"; S.q = DB.fam.village || ""; render(); toast("Choose your centre first."); return true; } S.tokPre = { name: o.who, reason: o.t, date: o.d && o.dl === 1 ? 1 : 0 }; S.tab = "token"; render(); top(); return true; }
    if (a === "pasha" && o) { DB.reqs.push({ id: uid("q"), name: o.who, mobile: DB.fam.mobile, place: DB.fam.village, reason: o.t, date: iso(today()) }); save(); toast("Request sent to your ASHA."); return true; }
    if (a === "pics" && o) { var ds = o.d.replace(/-/g, ""); download("health-reminder.ics", "text/calendar", "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Bharat HIE//Family plan//EN\r\nBEGIN:VEVENT\r\nUID:" + o.key.replace(/[^\w]/g, "") + "@bharathie\r\nDTSTAMP:" + new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z\r\nDTSTART;VALUE=DATE:" + ds + "\r\nSUMMARY:" + (o.who + ": " + o.t).replace(/[,;]/g, " ") + "\r\nDESCRIPTION:" + (o.w + " - " + o.why).replace(/[,;\n]/g, " ") + "\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n"); return true; }
    if (a === "fprint") { var all = famPlan().filter(function (x) { return x.st !== "done"; }); var w = '<div style="font-family:Arial;padding:16px"><h2 style="margin:0">Family health card — ' + esc(DB.fam.head) + '</h2><p>' + esc([DB.fam.village, DB.fam.district].filter(Boolean).join(", ")) + (DB.my ? " · " + esc(DB.my.name) : "") + " · printed " + fmt(iso(today())) + '</p><table style="border-collapse:collapse;width:100%;font-size:12px">' + "<tr><th style=\"text-align:left;border-bottom:1px solid #999\">Member</th><th style=\"text-align:left;border-bottom:1px solid #999\">What</th><th style=\"text-align:left;border-bottom:1px solid #999\">When</th><th style=\"text-align:left;border-bottom:1px solid #999\">Where</th><th style=\"border-bottom:1px solid #999\">Done ✓</th></tr>" + all.map(function (x) { return "<tr><td>" + esc(x.who) + "</td><td>" + esc(x.t) + "</td><td>" + (x.d ? fmt(x.d) : "Ongoing") + "</td><td>" + esc(x.w) + '</td><td style="border:1px solid #999;width:40px"></td></tr>'; }).join("") + "</table><p>Emergency: call 108. All services listed are free at government centres.</p></div>"; var p = document.getElementById("cn-print") || document.body.appendChild(Object.assign(document.createElement("div"), { id: "cn-print" })); p.innerHTML = w; document.documentElement.classList.add("cn-printing"); setTimeout(function () { try { window.print(); } catch (e) {} document.documentElement.classList.remove("cn-printing"); }, 50); return true; }
    return false;
  }

  /* -------------------------------- events -------------------------------- */
  function val(id) { var e = document.getElementById(id); return e ? String(e.value).trim() : ""; }
  function download(name, mime, text) { try { var b = new Blob([text], { type: mime }), a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 400); } catch (e) { toast("Download is not available here."); } }
  function csv(rows) { return rows.map(function (r) { return r.map(function (c) { return '"' + String(c == null ? "" : c).replace(/"/g, '""') + '"'; }).join(","); }).join("\n"); }
  function nextNo(cid, date) { return DB.tokens.filter(function (t) { return t.cid === cid && t.date === date; }).reduce(function (m, t) { return Math.max(m, t.no); }, 0) + 1; }
  function demoCentre() { return { name: "PHC Supe", t: "phc", d: "Pune", area: "Baramati", addr: "Supe, Baramati", lat: 18.2167, lon: 74.3667, ph: "", demo: 1 }; }
  function seedCentre(cid) {
    if (!DB.foot[cid]) { DB.foot[cid] = {}; [38, 44, 29, 51, 47, 35].forEach(function (n, i) { DB.foot[cid][addDays(-(6 - i))] = n; }); }
    var T = iso(today());
    if (!DB.tokens.some(function (t) { return t.cid === cid && t.date === T; })) [["Mahesh Gaikwad", "Fever / cough / cold"], ["Kavita Salunkhe", "Pregnancy check-up"], ["Dattatray Bhosale", "BP / sugar check & medicine refill"], ["Aai Kale", "Injury / pain"]].forEach(function (p) { DB.tokens.push({ id: uid("t"), cid: cid, date: T, no: nextNo(cid, T), name: p[0], reason: p[1], status: "Waiting", walk: 1, demo: 1 }); });
  }
  function onClick(e) {
    var t = e.target.closest("[data-c]"); if (!t) return;
    var a = t.getAttribute("data-c"), id = t.getAttribute("data-id"), v = t.getAttribute("data-v");
    if (t.tagName === "SELECT" || t.tagName === "INPUT" && t.type !== "checkbox" && t.type !== "button") return;
    if (a === "close") return close();
    if (famClick(a, t, id, v)) return;
    if (a === "tab") { S.tab = v; S.visit = null; render(); return top(); }
    if (a === "more") { S.n += 30; return render(); }
    if (a === "setmy") { var c = (S._list || []).filter(function (x) { return centreId(x) === id; })[0]; if (c) { DB.my = c; save(); toast("Saved as your centre."); render(); top(); } return; }
    if (a === "tok") {
      var nm = val("cn-tn"); if (!nm) return toast("Please write the patient's name.");
      var cid = centreId(DB.my), d = addDays(+val("cn-td")); var tk = { id: uid("t"), cid: cid, date: d, no: nextNo(cid, d), name: nm, mobile: val("cn-tm"), reason: val("cn-tr"), status: "Waiting", me: 1 };
      DB.tokens.push(tk); S.tokPre = null; save(); render(); return toast("Token " + tk.no + " booked for " + fmt(d) + ".");
    }
    if (a === "fb") { DB.fb.push({ cid: DB.my ? centreId(DB.my) : "", r: val("cn-fbr"), i: val("cn-fbi"), t: val("cn-fbt"), date: iso(today()) }); save(); render(); return toast("Thank you. Your feedback was sent."); }
    if (a === "creg") { DB.centre = Object.assign({}, DB.my, { person: val("cn-cp"), mobile: val("cn-cm"), hfr: val("cn-ch") }); seedCentre(centreId(DB.centre)); save(); render(); return toast("Centre registered."); }
    if (a === "cdemo") { DB.centre = demoCentre(); if (!DB.my) DB.my = DB.centre; seedCentre(centreId(DB.centre)); save(); render(); return toast("Centre loaded."); }
    if (a === "cout") { DB.centre = null; save(); return render(); }
    if (a === "walkin") { var c2 = centreId(DB.centre), T = iso(today()); DB.tokens.push({ id: uid("t"), cid: c2, date: T, no: nextNo(c2, T), name: "Walk-in patient " + nextNo(c2, T), reason: "General OPD", status: "Waiting", walk: 1 }); save(); render(); return toast("Walk-in added to the queue."); }
    if (a === "indent") { var c3 = centreId(DB.centre), st = DB.stock[c3].filter(function (s) { return s.q < s.min; }); return download("indent-" + iso(today()) + ".csv", "text/csv", csv([["Centre", "Item", "Unit", "In stock", "Minimum", "Requested (2 months)"]].concat(st.map(function (s) { return [DB.centre.name, s.n, s.u, s.q, s.min, Math.max(s.min * 2 - s.q, 0)]; })))); }
    if (a === "schsave") { var c4 = centreId(DB.centre), sc = {}; document.querySelectorAll('#cn-root [data-c="sch"]').forEach(function (i) { sc[i.getAttribute("data-v")] = i.value; }); DB.sched[c4] = sc; save(); return toast("Schedule saved. Citizens now see it under Free services."); }
    // ASHA
    if (a === "areg") { if (!val("cn-an") || !val("cn-av")) return toast("Please write your name and village."); DB.asha = { name: val("cn-an"), role: val("cn-ar"), village: val("cn-av"), mobile: val("cn-am"), centre: myCentreForAsha() }; if (!DB.hh) DB.hh = []; save(); return render(); }
    if (a === "ademo") { DB.asha = { name: "Savita Kamble", role: "ASHA", village: "Supe", mobile: "9xxxxxx100", centre: DB.centre || demoCentre(), demo: 1 }; if (!DB.centre) { DB.centre = DB.asha.centre; seedCentre(centreId(DB.centre)); } DB.hh = seedHouseholds(); save(); render(); return toast("Village loaded with 5 households."); }
    if (a === "aout") { DB.asha = null; save(); return render(); }
    if (a === "sync") { DB.visits.forEach(function (v) { v.synced = 1; }); save(); render(); return toast("Synced with the PHC."); }
    if (a === "visit") { S.visit = dueList()[+t.getAttribute("data-i")]; render(); return top(); }
    if (a === "vback") { S.visit = null; return render(); }
    if (a === "vsave") return saveVisit();
    if (a === "refer") return makeRef(false);
    if (a === "refer2") return makeRef(true);
    if (a === "hhnew") { S.hhEdit = 1; return render(); }
    if (a === "hhcancel") { S.hhEdit = null; return render(); }
    if (a === "hhsave") { if (!val("hh-h")) return toast("Write the head of family."); var hhn = { id: uid("h"), head: val("hh-h"), ward: val("hh-w"), mobile: val("hh-m"), m: [] }; HHQ.forEach(function (q) { hhn[q[0]] = val("hh-" + q[0]); }); DB.hh.push(hhn); S.hhEdit = null; save(); return render(); }
    if (a === "mnew") { S.mEdit = id; return render(); }
    if (a === "msave") {
      if (!val("mm-n")) return toast("Write the member's name.");
      var p = { id: uid("m"), name: val("mm-n"), sex: val("mm-s") }, cnd = val("mm-c"), x = val("mm-x");
      if (val("mm-d")) { p.dob = val("mm-d"); p.vacc = []; } else p.age = +val("mm-a") || null;
      if (cnd === "preg") p.preg = { lmp: x || addDays(-60) }; if (cnd === "newborn") p.newborn = { dob: x || iso(today()) }; if (cnd === "ncd") p.ncd = { date: x || iso(today()) }; if (cnd === "tb") p.tb = { start: x || iso(today()) };
      DB.hh.forEach(function (h) { if (h.id === id) h.m.push(p); }); S.mEdit = null; save(); render(); return toast("Member added.");
    }
    if (a === "wcsv") { var m = iso(today()).slice(0, 7); return download("asha-month-" + m + ".csv", "text/csv", csv([["Date", "Activity", "Person", "Household", "Result", "Referred"]].concat(DB.visits.filter(function (v) { return v.date.slice(0, 7) === m; }).map(function (v) { return [v.date, v.kind, v.pname, v.hh, v.notes.join("; ") || "Normal", v.ref ? "Yes" : "No"]; })))); }
    if (a === "rq") { if (!val("rq-n") || !val("rq-m")) return toast("Please write your name and mobile."); DB.reqs.push({ id: uid("q"), name: val("rq-n"), mobile: val("rq-m"), place: val("rq-p"), reason: val("rq-r"), date: iso(today()) }); save(); render(); return toast("Request sent to your ASHA."); }
  }
  function saveVisit() {
    var x = S.visit, k = x.kind === "fup" || x.kind === "req" || x.kind === "cbac" || x.kind === "vacc" || x.kind === "fam" ? (x.p && x.p.preg ? "anc" : "gen") : x.kind;
    var v = { sys: +val("cv-sys") || 0, dia: +val("cv-dia") || 0, sugar: +val("cv-sug") || 0, temp: +val("cv-tmp") || 0, signs: [].slice.call(document.querySelectorAll(".cv-sign:checked")).map(function (c) { return c.value; }) };
    var r = assess(k, v), T = iso(today());
    var rec = { id: uid("v"), date: T, kind: x.kind, pid: x.p && x.p.id, pname: x.p ? x.p.name : "", hh: x.h.head, hid: x.h.id, vals: v, notes: r.notes, note: val("cv-note"), sev: r.sev, synced: 0 };
    DB.visits.push(rec);
    if (x.p && x.p.id) { x.p.lastVisit = T; if (x.kind === "hbnc") { x.p.hbnc = x.p.hbnc || []; var age = daysBetween(x.p.newborn.dob, T); HBNC.forEach(function (d) { if (age >= d - 1 && age <= d + 2 && x.p.hbnc.indexOf(d) < 0) x.p.hbnc.push(d); }); } if (x.kind === "vacc" && document.getElementById("cv-vg") && document.getElementById("cv-vg").checked) { x.p.vacc = x.p.vacc || []; x.p.vacc.push(x.what.replace("Vaccines due: ", "")); } if (x.kind === "cbac") x.p.screened = T; if (v.sys) { if (v.sys >= 140 || v.dia >= 90 || x.p.ncd) x.p.ncd = Object.assign(x.p.ncd || {}, { bp: [v.sys, v.dia], date: T }); } if (v.sugar && v.sugar >= 200) { x.p.ncd = Object.assign(x.p.ncd || {}, { sugar: v.sugar, date: T }); } }
    if (x.kind === "fup") DB.refs.forEach(function (q) { if (q.id === x.ref) q.fdone = 1; });
    if (x.kind === "req") DB.reqs.forEach(function (q) { if (q.id === x.req) q.done = 1; });
    if (x.kind === "fam" && x.famKey) { DB.famSeen = DB.famSeen || {}; DB.famSeen[x.famKey] = T; if (document.getElementById("cv-fdone") && document.getElementById("cv-fdone").checked) DB.fam.done[x.famKey] = T; }
    save(); S.lastVisit = rec;
    var out = document.getElementById("cv-out");
    var msg = r.sev === 2 ? '<div class="cn-alert red"><b>Refer today — urgent.</b> ' + esc(r.notes.join("; ")) + '. If the person is unconscious, bleeding heavily, fitting or cannot breathe, call 108 now.</div><div class="cn-acts"><a class="cn-btn" href="tel:108">📞 Call 108</a><button class="cn-btn" data-c="refer2">Send urgent referral to PHC</button></div>'
      : r.sev === 1 ? '<div class="cn-alert amber"><b>Refer to the PHC for a check.</b> ' + esc(r.notes.join("; ")) + '.</div><div class="cn-acts"><button class="cn-btn" data-c="refer">Refer to PHC (normal)</button></div>'
      : '<div class="cn-alert green"><b>No danger signs found.</b> Visit saved. Next visit is added to the due list automatically.</div><div class="cn-acts"><button class="cn-ghost" data-c="vback">Back to due list</button><button class="cn-ghost" data-c="refer">Refer anyway</button></div>';
    if (out) out.innerHTML = msg;
  }
  function makeRef(urgent) {
    var v = S.lastVisit, c = myCentreForAsha(); if (!v) return;
    if (!c) return toast("Link a PHC first (Arogya Mandir module → My centre).");
    var cid = centreId(c), T = iso(today());
    var notes = v.notes.length ? v.notes : ["Referred by ASHA for check-up"];
    var ref = { id: uid("r"), cid: cid, date: T, time: now(), pname: v.pname, pid: v.pid, hid: v.hid, village: DB.asha.village, asha: DB.asha.name, notes: notes, sev: urgent ? 2 : 1, status: "Sent" };
    DB.refs.push(ref);
    DB.tokens.push({ id: uid("t"), cid: cid, date: T, no: nextNo(cid, T), name: v.pname, reason: notes[0], note: v.note, status: "Waiting", ref: ref.id, urgent: urgent ? 1 : 0 });
    v.ref = ref.id; save(); S.visit = null; S.tab = "refs"; render(); top();
    toast((urgent ? "Urgent referral" : "Referral") + " sent. The patient is now in the PHC queue.");
  }
  function onChange(e) {
    var t = e.target, a = t.getAttribute("data-c"); if (!a) return;
    if (a === "st") { S.st = t.value; S.d = ""; S.n = 30; return render(); }
    if (a === "d") { S.d = t.value; S.n = 30; return render(); }
    if (a === "seen" && t.value) {
      var T = iso(today()), cid = centreId(DB.centre), fu = { "Treated, medicines given": 7, "Tests done": 3, "Teleconsultation with specialist": 7, "Referred to CHC / district hospital": 2, "Admitted / emergency": 2 };
      DB.tokens.forEach(function (k) { if (k.id === t.getAttribute("data-id")) { k.status = "Seen"; k.outcome = t.value; if (k.ref) DB.refs.forEach(function (r) { if (r.id === k.ref) { r.status = "Seen"; r.outcome = t.value; r.follow = addDays(fu[t.value] || 7); } }); } });
      save(); render(); return toast("Marked as seen" + (t.value ? " — " + t.value : "") + ".");
    }
    if (a === "stq") { var cid2 = centreId(DB.centre); DB.stock[cid2][+t.getAttribute("data-i")].q = +t.value || 0; save(); return render(); }
  }
  function onInput(e) { var t = e.target; if (t.hasAttribute("data-fp")) { FD()[t.getAttribute("data-fp")] = t.value; save(); return; } if (t.getAttribute("data-c") === "q") { S.q = t.value; S.n = 30; clearTimeout(onInput.tm); onInput.tm = setTimeout(function () { var p = t.selectionStart; render(); setTimeout(function () { var n = document.querySelector('#cn-root [data-c="q"]'); if (n) { n.focus(); try { n.setSelectionRange(p, p); } catch (x) {} } }, 60); }, 300); } }

  /* ------------------------------ open/close ------------------------------ */
  function open(mod, tab) { S.mod = mod; S.tab = tab || (mod === "aam" ? "plan" : "today"); S.visit = null; S.st = S.st || curState(); var r = shell("", "", []); r.classList.add("on"); document.documentElement.style.overflow = "hidden"; render(); top(); }
  function close() { var r = document.getElementById("cn-root"); if (r) r.classList.remove("on"); document.documentElement.style.overflow = ""; }
  window.openAAM = function (t) { open("aam", t); };
  window.openASHA = function (t) { open("asha", t); };
  document.addEventListener("keydown", function (e) { var r = document.getElementById("cn-root"); if (e.key === "Escape" && r && r.classList.contains("on")) close(); });

  /* -------------------------------- styles -------------------------------- */
  var css = document.createElement("style");
  css.textContent = [
    "#cn-root{position:fixed;inset:0;z-index:99998;display:none;background:rgba(15,23,42,.5);backdrop-filter:blur(3px)}#cn-root.on{display:flex;justify-content:center}",
    ".cn-shell{width:100%;max-width:1180px;background:#F5F8FC;display:flex;flex-direction:column;box-shadow:0 0 60px rgba(0,0,0,.3);font-family:'Source Sans 3',system-ui,sans-serif;color:#14213D}",
    ".cn-top{display:flex;align-items:center;gap:10px;padding:10px 14px;background:#0F766E;color:#fff}.cn-top-t{flex:1}.cn-top-t b{display:block;font-size:18px}.cn-top-t span{font-size:12.5px;opacity:.9}",
    ".cn-x0{width:36px;height:36px;border-radius:50%;border:0;background:rgba(255,255,255,.2);color:#fff;font-size:17px;cursor:pointer}",
    ".cn-tabs{display:flex;gap:4px;padding:8px 12px 0;background:#fff;border-bottom:1px solid #E3E9F2;overflow-x:auto}.cn-tabs button{flex:none;border:0;background:none;padding:10px 14px;font:600 14.5px inherit;font-family:inherit;color:#4A5A75;border-bottom:3px solid transparent;cursor:pointer;white-space:nowrap}",
    "#cn-root .cn-tabs button.on{color:#111827!important;border-bottom:3px solid #1F2937!important;font-weight:700!important}",
    ".cn-body{flex:1;overflow-y:auto;overflow-x:hidden;min-width:0;width:100%}.cn-in{padding:18px 20px 70px;max-width:1120px;margin:0 auto}",
    ".cn-hero{background:linear-gradient(135deg,#0F766E,#0E9F6E);color:#fff;border-radius:18px;padding:22px 24px;margin-bottom:14px}.cn-hero.alt{background:linear-gradient(135deg,#334155,#475569)}.cn-hero.green{background:linear-gradient(135deg,#9A3412,#C2410C)}",
    "#cn-root h2{font-family:'Source Sans 3',system-ui,sans-serif!important;font-weight:700!important;letter-spacing:0!important}#cn-root .cn-hero h2{color:#fff!important;margin:4px 0 6px;font-size:24px}#cn-root .cn-h2{color:#14213D!important;font-size:18px;margin:20px 0 10px}#cn-root .cn-h2.m0{margin:2px 0}.cn-hero p{margin:0;max-width:680px;opacity:.95;line-height:1.5}",
    ".cn-eye{font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;opacity:.85}.cn-eye.dark{color:#0F766E;opacity:1}.cn-big{font-size:19px}",
    ".cn-card{background:#fff;border:1px solid #E3E9F2;border-radius:14px;padding:14px 16px;margin:10px 0}",
    ".cn-row{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap}.cn-acts{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:8px}",
    ".cn-row2{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:10px;margin:8px 0}.cn-row2 label,.cn-lab{display:flex;flex-direction:column;gap:4px;font-size:12.5px;font-weight:600;color:#4A5A75}",
    "#cn-root input,#cn-root select,#cn-root textarea{border:1px solid #D7E0EC;border-radius:10px;padding:8px 10px;font:14px inherit;font-family:inherit;background:#fff;color:#14213D;max-width:100%}#cn-root textarea{width:100%;box-sizing:border-box}",
    "#cn-root .cn-btn{display:inline-block;background:#fff!important;color:#111827!important;border:1.5px solid #1F2937!important;box-shadow:0 2px 0 #1F2937!important;border-radius:12px;padding:11px 18px;font:700 14.5px inherit;font-family:inherit;cursor:pointer;text-decoration:none}#cn-root .cn-btn.sm{padding:8px 13px;font-size:13.5px}#cn-root .cn-btn[disabled]{opacity:.45;cursor:not-allowed}",
    "#cn-root .cn-ghost{display:inline-block;background:#fff!important;color:#1F2937!important;border:1px solid #D1D5DB!important;border-radius:10px;padding:8px 12px;font:600 13.5px inherit;font-family:inherit;cursor:pointer;text-decoration:none}#cn-root .cn-ghost.sm{padding:5px 9px;font-size:12.5px}",
    ".cn-back{border:0;background:none;color:#0F766E;font:600 14px inherit;font-family:inherit;cursor:pointer;padding:4px 0}",
    ".cn-mini{font-size:12.5px;color:#5B6B86;margin:4px 0;line-height:1.5}.cn-sub{font-weight:700;font-size:13.5px;margin:12px 0 6px}",
    ".cn-filters{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0}.cn-in-q{flex:1;min-width:220px}",
    ".cn-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(340px,1fr));gap:10px}@media(max-width:760px){.cn-list{grid-template-columns:1fr}.cn-in{padding:12px 12px 80px}}",
    ".cn-fac,.cn-due{display:flex;gap:12px;background:#fff;border:1px solid #E3E9F2;border-radius:14px;padding:12px 14px}.cn-fac-ic{flex:none;width:42px;height:42px;border-radius:12px;background:#ECFDF5;display:grid;place-items:center;font-size:21px}.cn-fac-b{flex:1;min-width:0}",
    ".cn-due{flex-wrap:wrap}.cn-due .cn-fac-b{flex:1 1 200px}.cn-due>.cn-acts{flex:1 1 100%;justify-content:flex-end;margin-top:0}.cn-due.p2{border-left:5px solid #DC2626}.cn-due.p1{border-left:5px solid #F59E0B}.cn-due.p0{border-left:5px solid #94A3B8}",
    ".cn-pill{display:inline-flex;font-size:12px;font-weight:600;padding:3px 9px;border-radius:999px;background:#F0F3F8;color:#4A5A75}.cn-pill.green{background:#E6F4EA;color:#137333}.cn-pill.amber{background:#FEF3C7;color:#92400E}.cn-pill.red{background:#FDE8E8;color:#B91C1C}.cn-pill.blue{background:#E8F0FE;color:#1A56C4}.cn-pill.violet{background:#F1E8FD;color:#6B21A8}",
    ".cn-tags{display:flex;flex-wrap:wrap;gap:5px;margin-top:8px}",
    ".cn-free{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:12px}.cn-free div{background:#ECFDF5;border-radius:12px;padding:10px;text-align:center}.cn-free b{display:block;font-size:22px;color:#0F766E}.cn-free span{font-size:12px}@media(max-width:600px){.cn-free{grid-template-columns:repeat(2,1fr)}}",
    ".cn-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:8px}.cn-pk{background:#fff;border:1px solid #E3E9F2;border-radius:12px;padding:12px}.cn-pk span{font-size:22px}.cn-pk b{display:block;margin:4px 0 2px}.cn-pk small{color:#5B6B86}",
    ".cn-tbl{overflow-x:auto;background:#fff;border:1px solid #E3E9F2;border-radius:12px}.cn-tbl table{width:100%;border-collapse:collapse;font-size:13.5px}.cn-tbl th{text-align:left;background:#F7F9FC;padding:9px 10px;font-size:12px;color:#5B6B86}.cn-tbl td{padding:9px 10px;border-top:1px solid #EEF2F7;vertical-align:top}.cn-tbl small{color:#5B6B86}.cn-tbl td input{width:100%}",
    ".cn-urg td{background:#FEF2F2}.cn-low td{background:#FFFBEB}",
    ".cn-kpis{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px;margin:12px 0}.cn-kpi{background:#fff;border:1px solid #E3E9F2;border-radius:12px;padding:12px 14px}.cn-kpi b{display:block;font-size:24px;color:#0F766E}.cn-kpi span{font-size:12.5px;color:#5B6B86}.cn-kpi.warn b{color:#B45309}.cn-kpi.bad b{color:#B91C1C}",
    ".cn-bars{display:flex;gap:10px;align-items:flex-end;background:#fff;border:1px solid #E3E9F2;border-radius:12px;padding:14px;height:150px}.cn-bars div{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;font-size:12px}.cn-bars i{display:block;width:70%;max-width:46px;background:#0F766E;border-radius:6px 6px 0 0}.cn-bars b{margin-top:4px}.cn-bars span{color:#5B6B86}",
    ".cn-tok{display:flex;gap:14px;align-items:center}.cn-tok-n{font-size:30px;font-weight:800;color:#0F766E;background:#ECFDF5;border-radius:14px;padding:8px 16px}",
    ".cn-checks{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:4px}.cn-chk{display:flex;align-items:center;gap:8px;font-size:14px;padding:5px 0}",
    ".cn-alert{border-radius:12px;padding:12px 14px;margin:10px 0;font-size:14px}.cn-alert.red{background:#FEE2E2;border:1px solid #FCA5A5}.cn-alert.amber{background:#FEF3C7;border:1px solid #FCD34D}.cn-alert.green{background:#DCFCE7;border:1px solid #86EFAC}",
    ".cn-empty{background:#fff;border:1px dashed #C9D4E3;border-radius:14px;padding:20px;text-align:center;color:#5B6B86;margin:8px 0}",
    ".cn-toast{position:fixed;left:50%;bottom:28px;transform:translateX(-50%);background:#14213D;color:#fff;padding:11px 18px;border-radius:12px;font-size:14px;z-index:100000;box-shadow:0 8px 24px rgba(0,0,0,.25);max-width:90vw}",
    ".cn-plist{display:grid;grid-template-columns:repeat(auto-fill,minmax(420px,1fr));gap:8px}@media(max-width:760px){.cn-plist{grid-template-columns:1fr}}",
    ".cn-plan{display:flex;flex-wrap:wrap;gap:12px;background:#fff;border:1px solid #E3E9F2;border-radius:14px;padding:12px 14px}.cn-plan .cn-fac-b{flex:1 1 220px}.cn-plan>.cn-acts{flex:1 1 100%;justify-content:flex-end;margin-top:0}.cn-plan.over{border-left:5px solid #DC2626}.cn-plan.due{border-left:5px solid #F59E0B}.cn-plan.later{border-left:5px solid #94A3B8}.cn-plan.ongoing{border-left:5px solid #0F766E}.cn-plan.done{opacity:.7;border-left:5px solid #16A34A}",
    ".cn-chips{display:flex;gap:6px;overflow-x:auto;padding:4px 0 8px}.cn-chip{flex:none;border:1px solid #D7E0EC;background:#fff;border-radius:999px;padding:7px 12px;font:600 13.5px inherit;font-family:inherit;cursor:pointer;white-space:nowrap}#cn-root .cn-chip.on{background:#F3F4F6!important;border:2px solid #1F2937!important;color:#111827!important}.cn-dot{display:inline-grid;place-items:center;min-width:18px;height:18px;border-radius:9px;background:#FDE8E8;color:#B91C1C;font-size:11px;margin-left:4px}",
    ".cn-ob{max-width:820px;margin:0 auto}.cn-obsteps{display:flex;justify-content:center;gap:6px;align-items:center;margin:4px 0 8px;flex-wrap:wrap}.cn-obsteps span{width:28px;height:28px;border-radius:50%;display:grid;place-items:center;background:#E5E7EB;font-weight:700;font-size:13px}.cn-obsteps span.on{background:#1F2937;color:#fff}.cn-obsteps span.done{background:#DCFCE7;color:#137333}.cn-obsteps small{margin-right:10px;font-size:12.5px;color:#4A5A75}",
    ".cn-rnav{display:flex;justify-content:space-between;margin-top:14px}.cn-mf{background:#F9FAFB}",
    "#cn-print{display:none}@media print{html.cn-printing body>*:not(#cn-print){display:none!important}html.cn-printing #cn-print{display:block!important}}",
    ".cn-launch{display:block;width:100%;max-width:380px;margin:14px 0 6px;padding:14px 20px;border-radius:14px;font-size:16px;font-weight:700;cursor:pointer}"
  ].join("");
  document.head.appendChild(css);

  /* -------------- launch buttons on the existing service pages ------------- */
  // The existing PHC and ASHA dashboards (counts, Near me, directory) stay; these modules open from a button there.
  var HOOK = [[/^PHC\b/, "🏥  Open Arogya Mandir: token, free services & centre dashboard  →", "aam"], [/^ASHA\b/, "🏠  Open ASHA app: due list, visits & referrals  →", "asha"]];
  function inject() {
    var hs = document.querySelectorAll("h1,h2,h3");
    for (var i = 0; i < hs.length; i++) {
      var tx = hs[i].textContent.trim(), h = null; HOOK.forEach(function (x) { if (x[0].test(tx)) h = x.slice(1); });
      if (h && !hs[i].closest("#cn-root") && hs[i].parentElement && !hs[i].parentElement.querySelector(".cn-launch")) {
        var b = document.createElement("button"); b.className = "cn-launch"; b.textContent = h[0]; b.setAttribute("data-mod", h[1]);
        b.addEventListener("click", function (ev) { ev.preventDefault(); ev.stopPropagation(); open(this.getAttribute("data-mod")); });
        (hs[i].nextElementSibling || hs[i]).insertAdjacentElement("afterend", b);
      }
    }
  }
  var sch = false, mo = new MutationObserver(function () { if (sch) return; sch = true; requestAnimationFrame(function () { sch = false; inject(); }); });
  if (document.body) mo.observe(document.body, { childList: true, subtree: true });
  inject();
})();
