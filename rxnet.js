/* ============================================================================
   Prescription loop: three connected modules sharing one store.

   1. e-Consultation / Telemedicine (service key: consult)   window.openConsult()
      Citizen: who is the patient -> symptoms + danger signs (stops at 108) ->
      doctor type, video / audio / chat, language, from home or at the Arogya
      Mandir -> slot -> consent -> waiting room.
      Doctor: register (HPR), queue with triage summary, consult notes,
      e-prescription (NLEM 2022 medicines), tests, follow-up, referral,
      reports received with critical-value alerts.
   2. Pharmacies (service key: pharmacy)   window.openPharmacy()
      Citizen: send an e-prescription to a chosen pharmacy, pick up or home
      delivery, live status. Pharmacist: register, inbox, stock per item,
      substitute, ready, dispensed, log CSV.
   3. Pathology labs (service key: lab)   window.openLab()
      Citizen: book tests from a prescription at a chosen lab (registry /
      NABL) or home collection, track, read the report with ranges and flags.
      Lab: register, orders, sample collection, result entry with reference
      ranges, release; critical values alert the doctor.

   Storage: localStorage "bh-rx-v1" (this browser only). Demo data is marked.
   Real teleconsultations in India run on eSanjeevani; this module shows the
   workflow and links there.
   ========================================================================== */
(function () {
  "use strict";
  if (window.__bhRx) return; window.__bhRx = 1;

  var KEY = "bh-rx-v1";
  function load() { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch (e) { return {}; } }
  var DB = load();
  ["consults", "rx", "orders", "tests"].forEach(function (k) { DB[k] = DB[k] || []; });
  function save() { try { localStorage.setItem(KEY, JSON.stringify(DB)); } catch (e) {} }
  function care() { try { return JSON.parse(localStorage.getItem("bh-care-v1") || "{}"); } catch (e) { return {}; } }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function uid(p) { return (p || "x") + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); }
  function ymd(d) { var p = function (n) { return (n < 10 ? "0" : "") + n; }; return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()); }
  function today() { var d = new Date(); d.setHours(0, 0, 0, 0); return d; }
  function addDays(n) { var d = today(); d.setDate(d.getDate() + n); return ymd(d); }
  function fmt(s) { if (!s) return "—"; return new Date(s + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" }); }
  function nowHM() { var d = new Date(); return (d.getHours() < 10 ? "0" : "") + d.getHours() + ":" + (d.getMinutes() < 10 ? "0" : "") + d.getMinutes(); }
  function short(id) { return String(id).slice(-5).toUpperCase(); }

  /* ------------------------------ reference ------------------------------- */
  var SYM = [["fever", "🤒 Fever"], ["cough", "😷 Cough / cold"], ["stomach", "🤢 Stomach pain / vomiting"], ["loose", "🚽 Loose motions"], ["head", "🤕 Headache"], ["skin", "🩹 Skin rash / itching"], ["joint", "🦴 Joint / back pain"], ["bp", "🩺 BP / sugar follow-up"], ["preg", "🤰 Pregnancy question"], ["child", "👶 Child unwell"], ["mind", "🧠 Stress / sadness / sleep"], ["eye", "👁️ Eye problem"], ["ear", "👂 Ear / throat"], ["tooth", "🦷 Tooth pain"], ["women", "♀️ Periods / women's health"], ["other", "❓ Something else"]];
  var RED = ["Chest pain or pressure", "Severe breathlessness", "Unconscious or very drowsy", "Fits / convulsions", "Face drooping, arm weakness or slurred speech", "Heavy bleeding", "Severe injury, burn or snake / dog bite", "Pregnant with bleeding, fits or severe headache", "Baby not feeding, breathing fast or very cold", "Thoughts of ending one's life"];
  var SPEC = { gp: "General physician", ped: "Paediatrician", gyn: "Gynaecologist", derm: "Dermatologist", psy: "Psychiatrist / counsellor", dent: "Dentist", ent: "ENT specialist", eye: "Eye specialist" };
  function suggest(d) { var s = d.sym || [], age = +d.age || 30; if (age < 13 || s.indexOf("child") >= 0) return "ped"; if (s.indexOf("preg") >= 0 || s.indexOf("women") >= 0) return "gyn"; if (s.indexOf("mind") >= 0) return "psy"; if (s.indexOf("skin") >= 0) return "derm"; if (s.indexOf("tooth") >= 0) return "dent"; if (s.indexOf("eye") >= 0) return "eye"; if (s.indexOf("ear") >= 0) return "ent"; return "gp"; }
  var SLOTS = []; [10, 11, 12, 15, 16, 17].forEach(function (h) { [0, 20, 40].forEach(function (m) { SLOTS.push((h < 10 ? "0" : "") + h + ":" + (m ? m : "00")); }); });
  // Tests with reference ranges (adult; vary by lab, age and method).
  var TESTS = {
    cbc: { n: "Complete blood count (CBC)", f: [["Haemoglobin", "g/dL", "num", { F: [12, 15.5], M: [13, 17] }, [7, null]], ["WBC count", "/µL", "num", [4000, 11000], [2000, 30000]], ["Platelets", "lakh/µL", "num", [1.5, 4.5], [0.5, null]]] },
    hb: { n: "Haemoglobin", f: [["Haemoglobin", "g/dL", "num", { F: [12, 15.5], M: [13, 17] }, [7, null]]] },
    fbs: { n: "Blood sugar — fasting", f: [["Fasting glucose", "mg/dL", "num", [70, 99], [54, 400]]] },
    rbs: { n: "Blood sugar — random", f: [["Random glucose", "mg/dL", "num", [70, 139], [54, 400]]] },
    a1c: { n: "HbA1c", f: [["HbA1c", "%", "num", [4, 5.6], [null, 12]]] },
    urine: { n: "Urine routine", f: [["Albumin", "", "sel", ["Nil", "Trace", "+", "++", "+++"]], ["Sugar", "", "sel", ["Nil", "Trace", "+", "++", "+++"]], ["Pus cells", "/hpf", "num", [0, 5], [null, null]]] },
    mal: { n: "Malaria rapid test", f: [["Result", "", "sel", ["Negative", "Positive — P. vivax", "Positive — P. falciparum"]]] },
    dng: { n: "Dengue NS1", f: [["Result", "", "sel", ["Negative", "Positive"]]] },
    lipid: { n: "Lipid profile", f: [["Total cholesterol", "mg/dL", "num", [0, 199], [null, null]], ["LDL", "mg/dL", "num", [0, 99], [null, null]], ["HDL", "mg/dL", "num", [40, 100], [null, null]], ["Triglycerides", "mg/dL", "num", [0, 149], [null, 1000]]] },
    creat: { n: "Serum creatinine", f: [["Creatinine", "mg/dL", "num", [0.6, 1.2], [null, 5]]] },
    tsh: { n: "TSH (thyroid)", f: [["TSH", "mIU/L", "num", [0.4, 4], [null, null]]] },
    tb: { n: "Sputum test for TB (NAAT)", f: [["Result", "", "sel", ["MTB not detected", "MTB detected — rifampicin sensitive", "MTB detected — rifampicin resistant"]]] },
    xray: { n: "Chest X-ray", f: [["Report", "", "text"]] },
    ecg: { n: "ECG", f: [["Report", "", "text"]] }
  };
  var DX = ["Viral fever", "Acute respiratory infection", "Acute gastroenteritis", "Hypertension — follow-up", "Type 2 diabetes — follow-up", "Anaemia", "Urinary tract infection", "Fungal skin infection", "Allergic rhinitis", "Musculoskeletal pain", "Anxiety / stress", "Suspected TB — evaluate", "Suspected malaria / dengue — evaluate"];
  var FREQ = [["OD", "Once a day"], ["BD", "Twice a day"], ["TDS", "Three times a day"], ["HS", "At bedtime"], ["SOS", "Only if needed"], ["Weekly", "Once a week"]];
  function nlem() { return (window.MH_DIR && window.MH_DIR.meds) || []; }
  function loadScript(src) { return new Promise(function (ok) { var s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = ok; document.head.appendChild(s); }); }
  function ensureMH() { return window.MH_DIR ? Promise.resolve() : loadScript("data/mh_dir.js"); }

  /* ----------------------- places: pharmacies and labs --------------------- */
  function places(kind) {
    var j = window.MH_DIR, out = [];
    if (j) {
      var ti = j.tkeys.indexOf(kind === "pharm" ? "pharm" : "lab");
      j.fac.forEach(function (f) { if (f[1] === ti) out.push({ id: "f" + out.length, name: f[0], d: j.districts[f[2]] || "", addr: f[4] || "", pin: f[5] || "", ph: f[11] || "", lat: f[6], lon: f[7], src: "Registry" }); });
      if (kind === "lab") (j.labs || []).forEach(function (l, i) { out.push({ id: "n" + i, name: l[0], d: l[2], addr: l[3], pin: l[4], ph: l[5], nabl: l[6], valid: l[7], scope: l[8], src: "NABL" }); });
    }
    var st = (window.P && P.st && P.st !== "all") ? P.st : "Maharashtra", o = (window.OSM_DIR || {})[st];
    if (o) { var tk = ["phc", "sc", "hwc", "chc", "hosp", "mc", "clinic", "dental", "lab", "img", "dial", "pharm", "ayush", "physio", "blood", "cath"]; o.fac.forEach(function (f, i) { if (tk[f[1]] === (kind === "pharm" ? "pharm" : "lab")) out.push({ id: "o" + i, name: f[0], d: o.districts[f[2]] || "", addr: f[4] || "", pin: f[5] || "", ph: f[10] || "", lat: f[6], lon: f[7], src: "OpenStreetMap" }); }); }
    return out;
  }
  function mapLink(p) { return p.lat != null ? "https://www.google.com/maps/dir/?api=1&destination=" + p.lat + "," + p.lon : "https://www.google.com/maps/search/" + encodeURIComponent(p.name + " " + p.d + " " + (p.pin || "")); }

  /* ------------------------------ UI shell -------------------------------- */
  var S = { mod: "consult", tab: "", cw: 0, q: "", d: "", n: 24 };
  var MODS = {
    consult: ["e-Consultation", "See a doctor by video, phone or chat", [["new", "🩺 Consult a doctor"], ["mine", "📋 My consultations"], ["doc", "👩‍⚕️ Doctor dashboard"]]],
    pharmacy: ["Pharmacies", "Medicines on your e-prescription, near you", [["send", "💊 Get my medicines"], ["find", "📍 Pharmacies near me"], ["ph", "🏪 Pharmacy dashboard"]]],
    lab: ["Pathology labs", "Tests, home collection and reports", [["tests", "🧪 My tests & reports"], ["find", "📍 Labs near me"], ["lb", "🔬 Lab dashboard"]]]
  };
  function root() {
    var r = document.getElementById("rx-root");
    if (!r) { r = document.createElement("div"); r.id = "rx-root"; r.innerHTML = '<div class="cn-shell" role="dialog"><header class="cn-top rx-top"><button class="cn-x0" data-x="close">←</button><div class="cn-top-t"><b></b><span></span></div><button class="cn-x0" data-x="close">✕</button></header><nav class="cn-tabs"></nav><div class="cn-body"></div></div>'; document.body.appendChild(r); r.addEventListener("click", onClick); r.addEventListener("change", onChange); r.addEventListener("input", onInput); }
    return r;
  }
  function render() {
    var r = root(), m = MODS[S.mod];
    r.querySelector(".cn-top-t b").textContent = m[0]; r.querySelector(".cn-top-t span").textContent = m[1];
    r.querySelector(".cn-tabs").innerHTML = m[2].map(function (t) { return '<button class="' + (S.tab === t[0] ? "on" : "") + '" data-x="tab" data-v="' + t[0] + '">' + t[1] + "</button>"; }).join("");
    var h = "";
    if (S.mod === "consult") h = S.tab === "new" ? vWizard() : S.tab === "mine" ? (S.rxView ? vRx(S.rxView) : vMine()) : (S.open ? vConsultNote() : vDoc());
    if (S.mod === "pharmacy") h = S.tab === "send" ? vSend() : S.tab === "find" ? vPlaces("pharm") : vPharmDash();
    if (S.mod === "lab") h = S.tab === "tests" ? (S.report ? vReport(S.report) : vTests()) : S.tab === "find" ? vPlaces("lab") : (S.enter ? vEnter() : vLabDash());
    r.querySelector(".cn-body").innerHTML = '<div class="cn-in">' + h + "</div>";
  }
  function top() { var b = document.querySelector("#rx-root .cn-body"); if (b) b.scrollTop = 0; }
  function toast(t) { [].forEach.call(document.querySelectorAll("#rx-root .cn-toast"), function (x) { x.remove(); }); var d = document.createElement("div"); d.className = "cn-toast"; d.textContent = t; root().appendChild(d); setTimeout(function () { d.remove(); }, 2800); }
  function card(h, cls) { return '<div class="cn-card ' + (cls || "") + '">' + h + "</div>"; }
  function kpi(n, t, c) { return '<div class="cn-kpi ' + (c || "") + '"><b>' + n + "</b><span>" + t + "</span></div>"; }
  function pill(t, c) { return '<span class="cn-pill ' + (c || "") + '">' + esc(t) + "</span>"; }
  function stepper(names, st) { return '<div class="cn-obsteps">' + names.map(function (t, i) { return '<span class="' + (i === st ? "on" : i < st ? "done" : "") + '">' + (i < st ? "✓" : i + 1) + "</span><small>" + t + "</small>"; }).join("") + "</div>"; }
  function val(id) { var e = document.getElementById(id); return e ? (e.type === "checkbox" ? e.checked : String(e.value).trim()) : ""; }
  function download(name, mime, text) { try { var b = new Blob([text], { type: mime }), a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 400); } catch (e) { toast("Download is not available here."); } }
  function printHTML(h) { var p = document.getElementById("rx-print") || document.body.appendChild(Object.assign(document.createElement("div"), { id: "rx-print" })); p.innerHTML = h; document.documentElement.classList.add("rx-printing"); setTimeout(function () { try { window.print(); } catch (e) {} document.documentElement.classList.remove("rx-printing"); }, 50); }
  var ST_C = { Booked: "amber", Waiting: "amber", "In consultation": "blue", Completed: "green", Cancelled: "gray", Sent: "amber", Accepted: "blue", Ready: "blue", "Out for delivery": "violet", Delivered: "green", "Picked up": "green", Ordered: "amber", "Sample collected": "blue", "Report ready": "green" };

  /* ============================ e-CONSULTATION ============================= */
  function CD() { if (!DB.cdraft) DB.cdraft = { pid: "", name: "", age: "", sex: "F", mobile: "", sym: [], dur: "1–3 days", sev: "Mild", temp: "", note: "", red: [], spec: "", mode: "Video", lang: "Marathi", where: "home", day: 0, slot: "", consent: false }; return DB.cdraft; }
  var CW = ["Patient", "Problem", "Doctor", "Time", "Confirm"];
  function vWizard() {
    var d = CD(), st = S.cw || 0, body = "", fam = (care().fam || {}).members || [];
    var chip = function (on, a, v, t) { return '<button class="cn-chip' + (on ? " on" : "") + '" data-x="' + a + '" data-v="' + esc(v) + '">' + t + "</button>"; };
    if (S.emergency) return '<div class="cn-alert red rx-sos"><h2 class="cn-h2" style="margin-top:0">This needs emergency care now</h2><p><b>' + esc(d.red.join(", ")) + "</b> can be life-threatening. Do not wait for an online consultation.</p><div class=\"cn-acts\"><a class=\"cn-btn\" href=\"tel:108\">📞 Call 108 ambulance</a>" + (d.red.indexOf("Thoughts of ending one's life") >= 0 ? '<a class="cn-btn" href="tel:14416">📞 Tele-MANAS 14416</a>' : "") + '<button class="cn-ghost" data-x="sosback">← Back</button></div><div class="cn-mini">While waiting: keep the person lying on their side if drowsy, do not give food or water if unconscious, and keep any medicines or reports ready for the hospital.</div></div>';
    if (st === 0) body = '<h2 class="cn-h2">Who needs to see the doctor?</h2>' + (fam.length ? '<div class="cn-mini">From your family plan:</div><div class="cn-chips wrap">' + fam.map(function (m) { return chip(d.pid === m.id, "cpick", m.id, esc(m.name) + " · " + (m.age || "") + (m.age ? " yrs" : "")); }).join("") + chip(d.pid === "other", "cpick", "other", "+ Someone else") + "</div>" : "") +
      '<div class="cn-row2"><label>Patient name<input data-cd="name" value="' + esc(d.name) + '"></label><label>Age (years)<input data-cd="age" type="number" value="' + esc(d.age) + '"></label><label>Sex<select data-cd="sex"><option value="F"' + (d.sex === "F" ? " selected" : "") + '>Female</option><option value="M"' + (d.sex === "M" ? " selected" : "") + '>Male</option><option value="O"' + (d.sex === "O" ? " selected" : "") + '>Other</option></select></label><label>Mobile (the doctor calls this number)<input data-cd="mobile" type="tel" value="' + esc(d.mobile) + '"></label></div>';
    if (st === 1) body = '<h2 class="cn-h2">What is the problem?</h2><div class="cn-mini">Choose all that apply.</div><div class="cn-chips wrap">' + SYM.map(function (s) { return chip(d.sym.indexOf(s[0]) >= 0, "csym", s[0], s[1]); }).join("") + '</div><div class="cn-row2"><label>Since when<select data-cd="dur">' + ["Today", "1–3 days", "4–7 days", "More than a week", "More than a month"].map(function (x) { return "<option" + (d.dur === x ? " selected" : "") + ">" + x + "</option>"; }).join("") + '</select></label><label>How bad<select data-cd="sev">' + ["Mild", "Moderate", "Severe"].map(function (x) { return "<option" + (d.sev === x ? " selected" : "") + ">" + x + "</option>"; }).join("") + '</select></label><label>Temperature °F (if measured)<input data-cd="temp" type="number" step="0.1" value="' + esc(d.temp) + '"></label></div><label class="cn-lab">Tell the doctor more<textarea data-cd="note" rows="2" placeholder="e.g. fever at night, taking paracetamol since yesterday">' + esc(d.note) + "</textarea></label>" +
      '<div class="cn-sub">Danger signs — tick if any is present</div><div class="cn-checks">' + RED.map(function (r) { return '<label class="cn-chk"><input type="checkbox" class="rx-red" value="' + esc(r) + '"' + (d.red.indexOf(r) >= 0 ? " checked" : "") + "> " + esc(r) + "</label>"; }).join("") + "</div>";
    if (st === 2) { if (!d.spec) d.spec = suggest(d); body = '<h2 class="cn-h2">Which doctor and how?</h2><div class="cn-mini">Suggested from the problem: <b>' + SPEC[suggest(d)] + '</b>. You can change it.</div><div class="cn-chips wrap">' + Object.keys(SPEC).map(function (k) { return chip(d.spec === k, "cspec", k, SPEC[k]); }).join("") + "</div>" + (d.sym.indexOf("mind") >= 0 ? '<div class="cn-alert amber">Free, private mental-health support is also available any time on <b>Tele-MANAS 14416</b>.</div>' : "") +
      '<div class="cn-sub">How do you want to talk?</div><div class="cn-opts">' + [["Video", "📹 Video call", "Best when the doctor should see a rash, wound or the patient"], ["Audio", "📞 Phone call only", "Works on weak 2G network"], ["Chat", "💬 Chat with photos", "For follow-ups and reports"]].map(function (o) { return '<label class="cn-opt' + (d.mode === o[0] ? " on" : "") + '"><input type="radio" name="rx-mode" data-cd="mode" value="' + o[0] + '"' + (d.mode === o[0] ? " checked" : "") + "> <span><b>" + o[1] + "</b><small>" + o[2] + "</small></span></label>"; }).join("") + '</div><div class="cn-sub">Where will the patient be?</div><div class="cn-opts">' + [["home", "🏠 At home", "On your own phone"], ["aam", "🏥 At my Arogya Mandir", "The CHO helps, checks BP and joins the call"]].map(function (o) { return '<label class="cn-opt' + (d.where === o[0] ? " on" : "") + '"><input type="radio" name="rx-where" data-cd="where" value="' + o[0] + '"' + (d.where === o[0] ? " checked" : "") + "> <span><b>" + o[1] + "</b><small>" + o[2] + "</small></span></label>"; }).join("") + '</div><div class="cn-row2"><label>Language<select data-cd="lang">' + ["Marathi", "Hindi", "English", "Gujarati", "Kannada", "Telugu", "Tamil", "Bengali", "Odia", "Urdu"].map(function (x) { return "<option" + (d.lang === x ? " selected" : "") + ">" + x + "</option>"; }).join("") + "</select></label></div>"; }
    if (st === 3) { var day = addDays(+d.day), taken = DB.consults.filter(function (c) { return c.date === day && c.status !== "Cancelled"; }).map(function (c) { return c.slot; }), cut = +d.day === 0 ? nowHM() : "00:00";
      body = '<h2 class="cn-h2">Choose a time</h2><div class="cn-chips">' + chip(+d.day === 0, "cday", 0, "Today, " + fmt(addDays(0))) + chip(+d.day === 1, "cday", 1, "Tomorrow, " + fmt(addDays(1))) + '</div><div class="cn-slots">' + SLOTS.map(function (s) { var off = taken.indexOf(s) >= 0 || s <= cut; return '<button class="cn-slot' + (d.slot === s ? " on" : "") + '" data-x="cslot" data-v="' + s + '"' + (off ? " disabled" : "") + ">" + s + "</button>"; }).join("") + '</div><div class="cn-mini">Greyed-out times are booked or already past. Morning 10–1, evening 3–6.</div>'; }
    if (st === 4) body = '<h2 class="cn-h2">Check and book</h2><div class="cn-tbl"><table>' + [["Patient", d.name + ", " + d.age + " yrs, " + ({ F: "female", M: "male", O: "other" })[d.sex]], ["Problem", d.sym.map(function (k) { return (SYM.filter(function (s) { return s[0] === k; })[0] || [k, k])[1].replace(/^\S+\s/, ""); }).join(", ") + " · " + d.dur + " · " + d.sev + (d.temp ? " · " + d.temp + "°F" : "")], ["Doctor", SPEC[d.spec] + " · " + d.mode + " · " + d.lang], ["Where", d.where === "aam" ? "At my Arogya Mandir (assisted)" : "At home"], ["Time", fmt(addDays(+d.day)) + " at " + d.slot], ["Fee", "Free (government teleconsultation)"]].map(function (r) { return "<tr><th>" + r[0] + "</th><td>" + esc(r[1]) + "</td></tr>"; }).join("") + '</table></div><label class="cn-chk"><input type="checkbox" id="rx-consent"' + (d.consent ? " checked" : "") + "> I agree to a teleconsultation. The doctor's notes and prescription will be saved to the patient's health record.</label>";
    var nav = '<div class="cn-rnav">' + (st > 0 ? '<button class="cn-ghost" data-x="cback">← Back</button>' : "<span></span>") + (st < 4 ? '<button class="cn-btn" data-x="cnext">Next →</button>' : '<button class="cn-btn" data-x="cbook">Book consultation</button>') + "</div>";
    var live = DB.consults.filter(function (c) { return c.status === "Booked" || c.status === "In consultation"; });
    return (live.length && st === 0 ? card("<b>You have " + live.length + " upcoming consultation" + (live.length > 1 ? "s" : "") + '.</b> <button class="cn-ghost sm" data-x="tab" data-v="mine">Open</button>', "rx-note") : "") + '<div class="cn-ob">' + stepper(CW, st) + card(body + nav) + '<div class="cn-mini" style="text-align:center">National free teleconsultation service: <a href="https://esanjeevani.mohfw.gov.in/" target="_blank" rel="noopener">eSanjeevani ↗</a></div></div>';
  }
  function vMine() {
    var cs = DB.consults.slice().reverse();
    if (!cs.length) return '<div class="cn-empty">No consultations yet.</div><button class="cn-btn" data-x="tab" data-v="new">Consult a doctor</button>';
    return '<h2 class="cn-h2">My consultations</h2><div class="cn-plist">' + cs.map(function (c) {
      var rx = DB.rx.filter(function (r) { return r.cid === c.id; })[0], wait = c.status === "Booked" ? DB.consults.filter(function (x) { return x.date === c.date && x.status === "Booked" && x.slot < c.slot; }).length : 0;
      return card('<div class="cn-row"><div><b>' + esc(c.name) + "</b> · " + esc(SPEC[c.spec]) + '<div class="cn-mini">' + fmt(c.date) + " at " + c.slot + " · " + c.mode + " · Token " + short(c.id) + "</div></div>" + pill(c.status, ST_C[c.status]) + "</div>" +
        (c.status === "Booked" ? '<div class="cn-mini">' + (wait ? wait + " patient(s) before you. " : "You are next. ") + "Keep your phone free; the doctor will call " + esc(c.mobile || "you") + ".</div>" : "") +
        (rx ? '<div class="cn-mini">Diagnosis: <b>' + esc(rx.dx) + "</b> · " + rx.meds.length + " medicine(s) · " + rx.tests.length + " test(s)" + (rx.follow ? " · follow-up " + fmt(rx.follow) : "") + '</div><div class="cn-acts"><button class="cn-btn sm" data-x="rxview" data-id="' + rx.id + '">📄 Open prescription</button>' + (rx.meds.length ? '<button class="cn-ghost sm" data-x="gopharm" data-id="' + rx.id + '">💊 Get medicines</button>' : "") + (rx.tests.length ? '<button class="cn-ghost sm" data-x="golab" data-id="' + rx.id + '">🧪 Book tests</button>' : "") + "</div>" : c.status === "Booked" ? '<div class="cn-acts"><button class="cn-ghost sm" data-x="ccancel" data-id="' + c.id + '">Cancel</button></div>' : ""), "rx-c");
    }).join("") + "</div>";
  }
  function rxHTML(rx) {
    var c = DB.consults.filter(function (x) { return x.id === rx.cid; })[0] || {};
    return '<div class="jb-paper rx-paper"><div class="cn-row"><div><b style="font-size:17px">' + esc(rx.doctor) + "</b><div class=\"cn-mini\">" + esc(rx.dq || "") + " · " + esc(SPEC[rx.spec] || "") + (rx.hpr ? " · HPR " + esc(rx.hpr) : "") + '</div></div><div class="cn-mini">e-Prescription ' + short(rx.id) + "<br>" + fmt(rx.date) + "</div></div><hr>" +
      "<div><b>Patient:</b> " + esc(c.name) + ", " + esc(c.age) + " yrs, " + ({ F: "female", M: "male", O: "other" }[c.sex] || "") + " · " + esc(c.mobile || "") + "</div><div><b>Complaints:</b> " + esc(rx.cc) + "</div>" + (rx.find ? "<div><b>Findings:</b> " + esc(rx.find) + "</div>" : "") + "<div><b>Diagnosis:</b> " + esc(rx.dx) + "</div>" +
      (rx.meds.length ? '<div class="cn-sub">℞ Medicines</div><table class="rx-mt"><tr><th>#</th><th>Medicine</th><th>Dose</th><th>When</th><th>Days</th><th>Note</th></tr>' + rx.meds.map(function (m, i) { return "<tr><td>" + (i + 1) + "</td><td><b>" + esc(m.n) + "</b>" + (m.nlem ? ' <small class="cn-pill green">NLEM</small>' : "") + "</td><td>" + esc(m.dose) + "</td><td>" + esc(m.fq) + "</td><td>" + esc(m.days) + "</td><td>" + esc(m.ins || "") + "</td></tr>"; }).join("") + "</table>" : "") +
      (rx.tests.length ? '<div class="cn-sub">Tests</div><div>' + rx.tests.map(function (t) { return esc(TESTS[t].n); }).join(", ") + "</div>" : "") +
      (rx.advice ? '<div class="cn-sub">Advice</div><div>' + esc(rx.advice) + "</div>" : "") + (rx.ref && rx.ref !== "None" ? "<div><b>Referred to:</b> " + esc(rx.ref) + "</div>" : "") + (rx.follow ? "<div><b>Follow-up:</b> " + fmt(rx.follow) + "</div>" : "") +
      '<div class="cn-mini" style="margin-top:10px">Issued after teleconsultation. Go to a hospital at once if danger signs appear. Not valid for dispensing outside this portal.</div></div>';
  }
  function vRx(id) { var rx = DB.rx.filter(function (r) { return r.id === id; })[0]; if (!rx) { S.rxView = null; return vMine(); } return '<button class="cn-back" data-x="rxback">← My consultations</button>' + rxHTML(rx) + '<div class="cn-acts">' + (rx.meds.length ? '<button class="cn-btn" data-x="gopharm" data-id="' + rx.id + '">💊 Send to a pharmacy</button>' : "") + (rx.tests.length ? '<button class="cn-btn" data-x="golab" data-id="' + rx.id + '">🧪 Book the tests</button>' : "") + '<button class="cn-ghost" data-x="rxprint" data-id="' + rx.id + '">🖨️ Print / save PDF</button><a class="cn-ghost" target="_blank" rel="noopener" href="https://wa.me/?text=' + encodeURIComponent("e-Prescription " + short(rx.id) + " from " + rx.doctor + ": " + rx.meds.map(function (m) { return m.n + " " + m.dose + " " + m.fq + " x " + m.days + "d"; }).join("; ")) + '">Share on WhatsApp</a></div>'; }

  // ---------- doctor side ----------
  function demoDoctor() { return { name: "Dr. Kavita Deshmukh", dq: "MBBS, MD (General Medicine)", spec: "gp", hpr: "71-xxxx-xxxx-xxxx", langs: "Marathi, Hindi, English", demo: 1 }; }
  function vDoc() {
    var D = DB.doc;
    if (!D) return '<section class="cn-hero rx-hero"><div><div class="cn-eye">For doctors</div><h2>Your teleconsultation desk</h2><p>See booked patients with their symptoms and danger-sign check already done, write an e-prescription from the national essential medicines list, order tests and get the results back with critical values flagged.</p></div></section>' +
      card('<b>Register as a doctor</b><div class="cn-row2"><label>Name<input id="rd-n" placeholder="Dr. …"></label><label>Qualification<input id="rd-q" placeholder="MBBS, MD …"></label><label>Speciality<select id="rd-s">' + Object.keys(SPEC).map(function (k) { return '<option value="' + k + '">' + SPEC[k] + "</option>"; }).join("") + '</select></label><label>HPR ID (Health Professional Registry)<input id="rd-h"></label><label>Languages<input id="rd-l" value="Marathi, Hindi, English"></label></div><div class="cn-mini">Only doctors verified on the Health Professional Registry can issue prescriptions on the live system.</div><div class="cn-acts"><button class="cn-btn" data-x="dreg">Register</button><button class="cn-ghost" data-x="ddemo">Try a ready-made doctor profile</button></div>');
    var T = ymd(today()), q = DB.consults.filter(function (c) { return c.date >= T && (c.status === "Booked" || c.status === "In consultation"); }).sort(function (a, b) { return (a.date + a.slot) < (b.date + b.slot) ? -1 : 1; });
    var done = DB.consults.filter(function (c) { return c.status === "Completed" && c.date === T; }).length, reps = DB.tests.filter(function (t) { return t.status === "Report ready"; }), crit = reps.filter(function (t) { return t.crit && !t.seen; });
    return '<div class="cn-row"><div><div class="cn-eye dark">Doctor dashboard</div><h2 class="cn-h2 m0">' + esc(D.name) + '</h2><div class="cn-mini">' + esc(D.dq) + " · " + esc(SPEC[D.spec]) + " · HPR " + esc(D.hpr || "—") + '</div></div><button class="cn-ghost" data-x="dout">Sign out</button></div>' +
      '<div class="cn-kpis">' + kpi(q.filter(function (c) { return c.date === T; }).length, "Waiting today") + kpi(done, "Completed today") + kpi(DB.rx.length, "e-Prescriptions issued") + kpi(DB.tests.filter(function (t) { return t.status !== "Report ready"; }).length, "Tests pending") + kpi(crit.length, "Critical results", crit.length ? "bad" : "") + "</div>" +
      (crit.length ? '<div class="cn-alert red"><b>Critical results — act now:</b> ' + crit.map(function (t) { return esc(t.pname) + ": " + esc(TESTS[t.code].n) + " (" + esc(t.flagText) + ')  <button class="cn-ghost sm" data-x="seenrep" data-id="' + t.id + '">Seen</button>'; }).join("<br>") + "</div>" : "") +
      '<h2 class="cn-h2">Queue</h2>' + (q.length ? '<div class="cn-tbl"><table><tr><th>Time</th><th>Patient</th><th>Problem</th><th>Mode</th><th></th></tr>' + q.map(function (c) { return "<tr" + (c.sev === "Severe" ? ' class="cn-urg"' : "") + "><td><b>" + c.slot + "</b><br><small>" + fmt(c.date) + "</small></td><td>" + esc(c.name) + "<br><small>" + esc(c.age) + " yrs · " + esc(c.sex) + (c.where === "aam" ? " · at AAM" : "") + "</small></td><td>" + esc(c.symText) + "<br><small>" + esc(c.dur) + " · " + esc(c.sev) + (c.temp ? " · " + c.temp + "°F" : "") + "</small>" + (c.note ? "<br><small>“" + esc(c.note) + "”</small>" : "") + "</td><td>" + esc(c.mode) + "<br><small>" + esc(c.lang) + '</small></td><td><button class="cn-btn sm" data-x="dstart" data-id="' + c.id + '">' + (c.status === "In consultation" ? "Continue" : "Start") + "</button></td></tr>"; }).join("") + "</table></div>" : '<div class="cn-empty">No patients waiting. Bookings from "Consult a doctor" appear here.</div>') +
      '<h2 class="cn-h2">Reports received</h2>' + (reps.length ? '<div class="cn-tbl"><table><tr><th>Patient</th><th>Test</th><th>Result</th><th>Lab</th></tr>' + reps.slice().reverse().map(function (t) { return "<tr" + (t.crit ? ' class="cn-urg"' : "") + "><td>" + esc(t.pname) + "</td><td>" + esc(TESTS[t.code].n) + "</td><td>" + (t.flagText ? pill(t.flagText, t.crit ? "red" : "amber") : pill("Within range", "green")) + "</td><td>" + esc(t.lab || "") + "</td></tr>"; }).join("") + "</table></div>" : '<div class="cn-empty">Lab reports for your patients will appear here.</div>');
  }
  function vConsultNote() {
    var c = DB.consults.filter(function (x) { return x.id === S.open; })[0]; if (!c) { S.open = null; return vDoc(); }
    var past = DB.rx.filter(function (r) { var cc = DB.consults.filter(function (x) { return x.id === r.cid; })[0]; return cc && cc.name === c.name && cc.id !== c.id; });
    var n = S.note || (S.note = { cc: c.symText + " — " + c.dur + (c.note ? ". " + c.note : ""), find: "", bp: "", spo2: "", dx: "", advice: "Drink plenty of fluids. Return or call 108 if danger signs appear.", meds: [], tests: [], follow: "", ref: "None" });
    var meds = nlem();
    return '<button class="cn-back" data-x="dback">← Queue</button><div class="cn-row"><div><h2 class="cn-h2 m0">' + esc(c.name) + ", " + esc(c.age) + " yrs, " + esc(c.sex) + '</h2><div class="cn-mini">' + esc(c.mode) + " · " + esc(c.lang) + " · " + (c.where === "aam" ? "At Arogya Mandir with CHO" : "At home") + " · 📞 " + esc(c.mobile || "—") + '</div></div><div class="cn-acts"><a class="cn-btn sm" href="tel:' + esc(String(c.mobile || "").replace(/[^\d+]/g, "")) + '">📞 Call patient</a><a class="cn-ghost sm" target="_blank" rel="noopener" href="https://esanjeevani.mohfw.gov.in/">Open eSanjeevani ↗</a></div></div>' +
      (past.length ? '<div class="cn-alert amber"><b>Earlier prescriptions:</b> ' + past.map(function (r) { return fmt(r.date) + " — " + esc(r.dx); }).join("; ") + "</div>" : "") +
      card('<div class="cn-row2"><label>Complaints<input data-nt="cc" value="' + esc(n.cc) + '"></label><label>Findings (seen / reported)<input data-nt="find" value="' + esc(n.find) + '" placeholder="e.g. throat red, no rash"></label><label>BP (if measured)<input data-nt="bp" value="' + esc(n.bp) + '" placeholder="120/80"></label><label>SpO₂ % (if measured)<input data-nt="spo2" value="' + esc(n.spo2) + '"></label></div><label class="cn-lab">Diagnosis<input data-nt="dx" list="rx-dx" value="' + esc(n.dx) + '" placeholder="Provisional diagnosis"><datalist id="rx-dx">' + DX.map(function (x) { return '<option value="' + x + '">'; }).join("") + "</datalist></label>") +
      card('<div class="cn-sub" style="margin-top:0">℞ Medicines</div>' + (n.meds.length ? '<table class="rx-mt"><tr><th>Medicine</th><th>Dose</th><th>When</th><th>Days</th><th>Note</th><th></th></tr>' + n.meds.map(function (m, i) { return "<tr><td><b>" + esc(m.n) + "</b>" + (m.nlem ? ' <small class="cn-pill green">NLEM</small>' : "") + "</td><td>" + esc(m.dose) + "</td><td>" + esc(m.fq) + "</td><td>" + esc(m.days) + "</td><td>" + esc(m.ins) + '</td><td><a data-x="mrm" data-i="' + i + '" style="cursor:pointer;color:#B91C1C">✕</a></td></tr>'; }).join("") + "</table>" : '<div class="cn-mini">No medicines added.</div>') +
        '<div class="cn-row2"><label>Medicine (search the national essential list)<input id="rm-n" list="rx-nlem" placeholder="Type e.g. Paracetamol"><datalist id="rx-nlem">' + meds.map(function (m) { return '<option value="' + esc(m[0]) + '">' + esc(m[2]) + "</option>"; }).join("") + '</datalist></label><label>Dose / strength<input id="rm-d" placeholder="e.g. 500 mg, 1 tab"></label><label>When<select id="rm-f">' + FREQ.map(function (f) { return '<option value="' + f[0] + '">' + f[0] + " — " + f[1] + "</option>"; }).join("") + '</select></label><label>Days<input id="rm-days" type="number" min="1" value="3"></label><label>Note<select id="rm-i"><option>After food</option><option>Before food</option><option>With water</option><option></option></select></label></div><button class="cn-ghost sm" data-x="madd">+ Add medicine</button><div class="cn-mini">' + meds.length + " medicines from the National List of Essential Medicines 2022 are available to pick; any other name can be typed.</div>") +
      card('<div class="cn-sub" style="margin-top:0">Tests</div><div class="cn-chips wrap">' + Object.keys(TESTS).map(function (k) { return '<button class="cn-chip' + (n.tests.indexOf(k) >= 0 ? " on" : "") + '" data-x="ttog" data-v="' + k + '">' + (n.tests.indexOf(k) >= 0 ? "✓ " : "+ ") + esc(TESTS[k].n) + "</button>"; }).join("") + '</div><label class="cn-lab">Advice<textarea data-nt="advice" rows="2">' + esc(n.advice) + '</textarea></label><div class="cn-row2"><label>Follow-up<select data-nt="follow"><option value="">None</option>' + [3, 5, 7, 14, 30].map(function (k) { return '<option value="' + k + '"' + (String(n.follow) === String(k) ? " selected" : "") + ">After " + k + " days</option>"; }).join("") + '</select></label><label>Refer to<select data-nt="ref">' + ["None", "Arogya Mandir / PHC", "CHC / rural hospital", "District hospital", "Specialist (in person)"].map(function (x) { return "<option" + (n.ref === x ? " selected" : "") + ">" + x + "</option>"; }).join("") + "</select></label></div>") +
      '<div class="cn-acts"><button class="cn-btn" data-x="issue">✍️ Issue e-prescription & close consult</button><button class="cn-ghost" data-x="dback">Save & back</button></div>';
  }

  /* =============================== PHARMACY ================================ */
  function vSend() {
    var pend = DB.rx.filter(function (r) { return r.meds.length; }), my = DB.myPharm;
    var ords = DB.orders.slice().reverse();
    var h = '<section class="cn-hero rx-hero2"><div><div class="cn-eye">Get my medicines</div><h2>Send your e-prescription to a pharmacy</h2><p>Choose a pharmacy once. It checks stock, tells you when the medicines are ready, and can deliver to your home. Ask for generic medicines — they cost much less, and Jan Aushadhi Kendras sell generics.</p></div></section>';
    h += card(my ? '<div class="cn-row"><div><div class="cn-eye dark">My pharmacy</div><b>' + esc(my.name) + '</b><div class="cn-mini">' + esc([my.addr, my.d].filter(Boolean).join(", ")) + '</div></div><div class="cn-acts"><a class="cn-ghost sm" href="' + mapLink(my) + '" target="_blank" rel="noopener">Directions</a><button class="cn-ghost sm" data-x="tab" data-v="find">Change</button></div></div>' : '<b>No pharmacy chosen yet.</b> <button class="cn-btn sm" data-x="tab" data-v="find">Choose a pharmacy</button> <button class="cn-ghost sm" data-x="pdemo">Use a ready-made pharmacy</button>');
    h += '<h2 class="cn-h2">Prescriptions</h2>' + (pend.length ? '<div class="cn-plist">' + pend.slice().reverse().map(function (r) {
      var o = DB.orders.filter(function (x) { return x.rxid === r.id; })[0], c = DB.consults.filter(function (x) { return x.id === r.cid; })[0] || {};
      return card('<div class="cn-row"><div><b>' + esc(c.name || "") + "</b> · " + esc(r.dx) + '<div class="cn-mini">' + fmt(r.date) + " · " + esc(r.doctor) + "</div></div>" + (o ? pill(o.status, ST_C[o.status]) : "") + "</div><ul class=\"rx-ul\">" + r.meds.map(function (m) { var it = o && o.items ? o.items.filter(function (x) { return x.n === m.n; })[0] : null; return "<li><b>" + esc(m.n) + "</b> " + esc(m.dose) + " · " + esc(m.fq) + " × " + esc(m.days) + "d" + (it && it.av !== "yes" ? " — " + (it.av === "sub" ? "substitute: " + esc(it.sub) : "not available") : "") + "</li>"; }).join("") + "</ul>" +
        (o ? '<div class="rx-track">' + ["Sent", "Accepted", "Ready", o.mode === "delivery" ? "Out for delivery" : "Picked up", o.mode === "delivery" ? "Delivered" : ""].filter(Boolean).map(function (s, i, a) { var k = a.indexOf(o.status); return '<span class="' + (i <= k ? "on" : "") + '">' + s + "</span>"; }).join("") + '</div><div class="cn-mini">' + esc(o.pname) + " · " + (o.mode === "delivery" ? "Home delivery to " + esc(o.addr) : "Pick up at the counter") + (o.total ? " · Bill ₹" + o.total : "") + "</div>" :
          (my ? '<div class="cn-row2"><label>How<select id="po-m-' + r.id + '"><option value="pickup">I will pick up</option><option value="delivery">Deliver to my home</option></select></label><label>Address / landmark (for delivery)<input id="po-a-' + r.id + '"></label></div><button class="cn-btn sm" data-x="psend" data-id="' + r.id + '">Send to ' + esc(my.name) + "</button>" : '<div class="cn-mini">Choose a pharmacy first.</div>')), "rx-c");
    }).join("") + "</div>" : '<div class="cn-empty">No e-prescriptions yet. After an e-Consultation, the doctor\'s prescription appears here.</div><button class="cn-ghost" data-x="goconsult">Consult a doctor</button>');
    return h;
  }
  function vPlaces(kind) {
    if (!window.MH_DIR) { if (!S._mhTried) { S._mhTried = 1; ensureMH().then(render); return '<div class="cn-mini">Loading the directory…</div>'; } return '<div class="cn-empty">The directory could not be loaded here.</div>'; }
    var all = places(kind), q = S.q.toLowerCase(), list = all.filter(function (p) { return (!S.d || p.d === S.d) && (!q || (p.name + " " + p.addr + " " + p.pin + " " + p.d).toLowerCase().indexOf(q) >= 0); });
    if (kind === "lab") list.sort(function (a, b) { return (b.src === "NABL") - (a.src === "NABL"); });
    var dists = {}; all.forEach(function (p) { if (p.d) dists[p.d] = 1; });
    var my = kind === "pharm" ? DB.myPharm : DB.myLab;
    return '<h2 class="cn-h2">' + (kind === "pharm" ? "Pharmacies" : "Laboratories") + ' near you</h2><div class="cn-filters"><select data-x="fd"><option value="">All districts</option>' + Object.keys(dists).sort().map(function (d) { return "<option" + (S.d === d ? " selected" : "") + ">" + esc(d) + "</option>"; }).join("") + '</select><input class="cn-in-q" data-x="fq" value="' + esc(S.q) + '" placeholder="Name, area or PIN"></div><div class="cn-mini">' + list.length.toLocaleString("en-IN") + " places. Sources: government facility registry" + (kind === "lab" ? ", NABL directory (accredited labs, with certificate number)" : "") + " and OpenStreetMap.</div>" +
      '<div class="cn-list">' + list.slice(0, S.n).map(function (p) { var me = my && my.id === p.id && my.name === p.name; return '<div class="cn-fac"><div class="cn-fac-ic">' + (kind === "pharm" ? "💊" : "🧪") + '</div><div class="cn-fac-b"><b>' + esc(p.name) + '</b><div class="cn-mini">' + pill(p.src === "NABL" ? "NABL " + p.nabl : p.src, p.src === "NABL" ? "green" : "") + (p.valid ? " valid till " + esc(p.valid) : "") + '</div><div class="cn-mini">📍 ' + esc([p.addr, p.d, p.pin].filter(Boolean).join(", ")) + "</div>" + (p.scope ? '<div class="cn-mini">' + esc(p.scope.join(", ")) + "</div>" : "") + '<div class="cn-acts"><a class="cn-ghost sm" href="' + mapLink(p) + '" target="_blank" rel="noopener">Directions</a>' + (p.ph && p.ph.length > 5 ? '<a class="cn-ghost sm" href="tel:' + esc(String(p.ph).replace(/[^\d+]/g, "")) + '">📞 ' + esc(p.ph) + "</a>" : "") + (me ? pill("✓ Chosen", "green") : '<button class="cn-ghost sm" data-x="pick" data-k="' + kind + '" data-id="' + p.id + '">Choose</button>') + "</div></div></div>"; }).join("") + "</div>" + (list.length > S.n ? '<button class="cn-ghost" data-x="more">Show more</button>' : "");
  }
  function demoPharm() { return { id: "demo-ph", name: "Jan Aushadhi Kendra, Baramati", d: "Pune", addr: "Near ST stand, Baramati", lic: "MH-PZ-xxxxx", demo: 1 }; }
  function vPharmDash() {
    var P0 = DB.pharm;
    if (!P0) return '<section class="cn-hero rx-hero2"><div><div class="cn-eye">For pharmacists</div><h2>e-Prescriptions straight to your counter</h2><p>Receive prescriptions from teleconsultations, mark what is in stock, offer generic substitutes, and tell the patient when it is ready or out for delivery.</p></div></section>' + card('<b>Register your pharmacy</b><div class="cn-row2"><label>Pharmacy name<input id="rp-n"></label><label>Drug licence number<input id="rp-l"></label><label>Pharmacist registration no.<input id="rp-r"></label><label>District<input id="rp-d"></label></div><div class="cn-acts"><button class="cn-btn" data-x="preg">Register</button><button class="cn-ghost" data-x="pdemo2">Try a ready-made pharmacy</button></div>');
    var mine = DB.orders.filter(function (o) { return o.pid === P0.id; }), open = mine.filter(function (o) { return ["Delivered", "Picked up"].indexOf(o.status) < 0; });
    return '<div class="cn-row"><div><div class="cn-eye dark">Pharmacy dashboard</div><h2 class="cn-h2 m0">' + esc(P0.name) + '</h2><div class="cn-mini">Licence ' + esc(P0.lic || "—") + '</div></div><div class="cn-acts"><button class="cn-ghost" data-x="plog">⬇️ Dispensing log (CSV)</button><button class="cn-ghost" data-x="pout">Sign out</button></div></div>' +
      '<div class="cn-kpis">' + kpi(mine.filter(function (o) { return o.status === "Sent"; }).length, "New prescriptions", "warn") + kpi(open.length, "Open orders") + kpi(mine.filter(function (o) { return o.status === "Ready"; }).length, "Ready to hand over") + kpi(mine.filter(function (o) { return o.mode === "delivery" && o.status !== "Delivered"; }).length, "Home deliveries") + kpi(mine.length - open.length, "Completed") + "</div>" +
      '<h2 class="cn-h2">Inbox</h2>' + (open.length ? open.map(function (o) {
        var r = DB.rx.filter(function (x) { return x.id === o.rxid; })[0] || { meds: [] };
        return card('<div class="cn-row"><div><b>' + esc(o.patient) + "</b> · e-Rx " + short(o.rxid) + " · " + esc(r.doctor || "") + '<div class="cn-mini">' + (o.mode === "delivery" ? "🛵 Deliver to: " + esc(o.addr) : "🏪 Pick-up") + " · received " + esc(o.time) + "</div></div>" + pill(o.status, ST_C[o.status]) + "</div>" +
          '<table class="rx-mt"><tr><th>Medicine</th><th>Dose · when · days</th><th>Stock</th><th>Substitute</th><th>Price ₹</th></tr>' + o.items.map(function (it, i) { return "<tr><td><b>" + esc(it.n) + "</b></td><td>" + esc(it.dose + " · " + it.fq + " · " + it.days + "d") + '</td><td><select data-x="pav" data-id="' + o.id + '" data-i="' + i + '"><option value="yes"' + (it.av === "yes" ? " selected" : "") + '>In stock</option><option value="sub"' + (it.av === "sub" ? " selected" : "") + '>Substitute</option><option value="no"' + (it.av === "no" ? " selected" : "") + '>Not available</option></select></td><td><input data-x="psub" data-id="' + o.id + '" data-i="' + i + '" value="' + esc(it.sub || "") + '" placeholder="generic / other strength"></td><td><input type="number" data-x="ppr" data-id="' + o.id + '" data-i="' + i + '" value="' + esc(it.pr || "") + '" style="width:80px"></td></tr>'; }).join("") + "</table>" +
          '<div class="cn-acts">' + (o.status === "Sent" ? '<button class="cn-btn sm" data-x="pst" data-id="' + o.id + '" data-v="Accepted">Accept</button>' : "") + (o.status === "Accepted" ? '<button class="cn-btn sm" data-x="pst" data-id="' + o.id + '" data-v="Ready">Mark ready & notify patient</button>' : "") + (o.status === "Ready" ? (o.mode === "delivery" ? '<button class="cn-btn sm" data-x="pst" data-id="' + o.id + '" data-v="Out for delivery">Send for delivery</button>' : '<button class="cn-btn sm" data-x="pst" data-id="' + o.id + '" data-v="Picked up">Handed over</button>') : "") + (o.status === "Out for delivery" ? '<button class="cn-btn sm" data-x="pst" data-id="' + o.id + '" data-v="Delivered">Delivered</button>' : "") + "</div>", "rx-c");
      }).join("") : '<div class="cn-empty">No open prescriptions. Patients who choose your pharmacy send their e-prescriptions here.</div>');
  }

  /* ================================== LAB ================================== */
  function vTests() {
    var my = DB.myLab, rxs = DB.rx.filter(function (r) { return r.tests.length; });
    var h = '<section class="cn-hero rx-hero3"><div><div class="cn-eye">Tests & reports</div><h2>Book the tests your doctor ordered</h2><p>Choose a lab (NABL-accredited labs are marked) or ask for home sample collection. The report comes to you and to your doctor, with values outside the normal range flagged.</p></div></section>';
    h += card(my ? '<div class="cn-row"><div><div class="cn-eye dark">My lab</div><b>' + esc(my.name) + "</b>" + (my.nabl ? " " + pill("NABL " + my.nabl, "green") : "") + '<div class="cn-mini">' + esc([my.addr, my.d].filter(Boolean).join(", ")) + '</div></div><button class="cn-ghost sm" data-x="tab" data-v="find">Change</button></div>' : '<b>No lab chosen yet.</b> <button class="cn-btn sm" data-x="tab" data-v="find">Choose a lab</button> <button class="cn-ghost sm" data-x="ldemo">Use a ready-made lab</button>');
    h += '<h2 class="cn-h2">Ordered tests</h2>' + (rxs.length ? '<div class="cn-plist">' + rxs.slice().reverse().map(function (r) {
      var c = DB.consults.filter(function (x) { return x.id === r.cid; })[0] || {}, ts = DB.tests.filter(function (t) { return t.rxid === r.id; });
      return card('<div><b>' + esc(c.name || "") + "</b> · " + esc(r.doctor) + " · " + fmt(r.date) + "</div>" + '<div class="cn-tbl" style="margin-top:6px"><table>' + r.tests.map(function (k) { var t = ts.filter(function (x) { return x.code === k; })[0]; return "<tr><td>" + esc(TESTS[k].n) + "</td><td>" + (t ? pill(t.status, ST_C[t.status]) + (t.status === "Report ready" && t.flagText ? " " + pill(t.flagText, t.crit ? "red" : "amber") : "") : pill("Not booked", "gray")) + "</td><td>" + (t && t.status === "Report ready" ? '<button class="cn-ghost sm" data-x="rep" data-id="' + t.id + '">View report</button>' : t ? esc(t.mode === "home" ? "Home collection " + fmt(t.when) + " " + t.slot : "Visit lab " + fmt(t.when) + " " + t.slot) : "") + "</td></tr>"; }).join("") + "</table></div>" +
        (ts.length < r.tests.length ? (my ? '<div class="cn-row2"><label>Sample<select id="lb-m-' + r.id + '"><option value="lab">I will visit the lab</option><option value="home">Home collection</option></select></label><label>Day<select id="lb-d-' + r.id + '"><option value="0">Today</option><option value="1" selected>Tomorrow</option><option value="2">Day after</option></select></label><label>Time<select id="lb-t-' + r.id + '">' + ["7:00–9:00 (fasting)", "9:00–11:00", "11:00–13:00", "16:00–18:00"].map(function (x) { return "<option>" + x + "</option>"; }).join("") + '</select></label><label>Address (home collection)<input id="lb-a-' + r.id + '"></label></div>' + (r.tests.indexOf("fbs") >= 0 || r.tests.indexOf("lipid") >= 0 ? '<div class="cn-mini">Fasting test: no food for 8–10 hours before the sample (water is fine).</div>' : "") + '<button class="cn-btn sm" data-x="lbook" data-id="' + r.id + '">Book at ' + esc(my.name) + "</button>" : '<div class="cn-mini">Choose a lab first.</div>') : ""), "rx-c");
    }).join("") + "</div>" : '<div class="cn-empty">No tests ordered yet. Tests your doctor orders in an e-Consultation appear here.</div>');
    return h;
  }
  function rangeOf(f, sex) { var r = f[3]; return Array.isArray(r) ? r : (r[sex] || r.F); }
  function judge(t) {
    var def = TESTS[t.code], flags = [], crit = false;
    def.f.forEach(function (f, i) { var v = t.vals[i]; if (v === "" || v == null) return;
      if (f[2] === "num") { var x = +v, r = rangeOf(f, t.sex), c = f[4] || []; if (x < r[0]) flags.push(f[0] + " low"); else if (x > r[1]) flags.push(f[0] + " high"); if ((c[0] != null && x < c[0]) || (c[1] != null && x > c[1])) crit = true; }
      else if (f[2] === "sel" && f[3].indexOf(v) > 0) { flags.push(def.f.length === 1 ? v : f[0] + " " + v); if (/falciparum|resistant/.test(v)) crit = true; } });
    t.flagText = flags.join(", "); t.crit = crit;
  }
  function vReport(id) {
    var t = DB.tests.filter(function (x) { return x.id === id; })[0]; if (!t) { S.report = null; return vTests(); }
    var def = TESTS[t.code];
    return '<button class="cn-back" data-x="repback">← My tests</button><div class="jb-paper rx-paper"><div class="cn-row"><div><b style="font-size:17px">' + esc(t.lab) + "</b>" + (t.nabl ? " " + pill("NABL " + t.nabl, "green") : "") + '<div class="cn-mini">Sample ' + esc(t.sid || "") + " · collected " + fmt(t.colDate) + " · reported " + fmt(t.repDate) + '</div></div><div class="cn-mini">Patient: <b>' + esc(t.pname) + "</b><br>Referred by " + esc(t.doctor) + '</div></div><hr><h3 style="margin:6px 0">' + esc(def.n) + '</h3><table class="rx-mt"><tr><th>Test</th><th>Result</th><th>Unit</th><th>Normal range</th><th></th></tr>' + def.f.map(function (f, i) { var v = t.vals[i], r = f[2] === "num" ? rangeOf(f, t.sex) : null, out = f[2] === "num" && v !== "" && (+v < r[0] || +v > r[1]), bad = f[2] === "sel" && f[3].indexOf(v) > 0; return "<tr" + (out || bad ? ' style="background:#FEF2F2"' : "") + "><td>" + esc(f[0]) + "</td><td><b>" + esc(v) + "</b></td><td>" + esc(f[1]) + "</td><td>" + (r ? r[0] + " – " + r[1] : f[2] === "sel" ? esc(f[3][0]) : "") + "</td><td>" + (out ? (+v < r[0] ? "↓ Low" : "↑ High") : bad ? "⚠" : "") + "</td></tr>"; }).join("") + "</table>" + (t.remark ? '<div class="cn-mini">Remark: ' + esc(t.remark) + "</div>" : "") +
      (t.crit ? '<div class="cn-alert red">A result is in the critical range. Your doctor has been alerted. If you feel unwell, go to the nearest hospital or call 108.</div>' : t.flagText ? '<div class="cn-alert amber">Some values are outside the normal range. Your doctor has the report and will advise you at the follow-up.</div>' : '<div class="cn-alert green">All values are within the normal range.</div>') +
      '<div class="cn-mini">Normal ranges are for adults and differ between labs and methods. Discuss the report with your doctor.</div></div><div class="cn-acts"><button class="cn-ghost" data-x="repprint" data-id="' + t.id + '">🖨️ Print / save PDF</button></div>';
  }
  function demoLab() { return { id: "demo-lab", name: "District Public Health Lab, Baramati", d: "Pune", addr: "Sub-district hospital campus", nabl: "", demo: 1 }; }
  function vLabDash() {
    var L = DB.lab;
    if (!L) return '<section class="cn-hero rx-hero3"><div><div class="cn-eye">For laboratories</div><h2>Orders in, reports out — to patient and doctor</h2><p>See test orders from teleconsultations, plan home collections, enter results with reference ranges, and release reports. Critical values alert the doctor at once.</p></div></section>' + card('<b>Register your lab</b><div class="cn-row2"><label>Lab name<input id="rl-n"></label><label>NABL certificate no. (if accredited)<input id="rl-c"></label><label>District<input id="rl-d"></label></div><div class="cn-acts"><button class="cn-btn" data-x="lreg">Register</button><button class="cn-ghost" data-x="ldemo2">Try a ready-made lab</button></div>');
    var mine = DB.tests.filter(function (t) { return t.lid === L.id; }), T = ymd(today());
    var row = function (t) { return "<tr" + (t.crit ? ' class="cn-urg"' : "") + "><td><b>" + esc(t.pname) + "</b><br><small>" + esc(t.age) + " yrs · " + esc(t.sex) + "</small></td><td>" + esc(TESTS[t.code].n) + "</td><td>" + (t.mode === "home" ? "🏠 Home: " + esc(t.addr || "") : "🏥 Lab visit") + "<br><small>" + fmt(t.when) + " " + esc(t.slot) + "</small></td><td>" + pill(t.status, ST_C[t.status]) + "</td><td>" + (t.status === "Ordered" ? '<button class="cn-btn sm" data-x="lcol" data-id="' + t.id + '">Sample collected</button>' : t.status === "Sample collected" ? '<button class="cn-btn sm" data-x="lent" data-id="' + t.id + '">Enter results</button>' : (t.flagText ? pill(t.flagText, t.crit ? "red" : "amber") : pill("Normal", "green"))) + "</td></tr>"; };
    return '<div class="cn-row"><div><div class="cn-eye dark">Lab dashboard</div><h2 class="cn-h2 m0">' + esc(L.name) + '</h2><div class="cn-mini">' + (L.nabl ? "NABL " + esc(L.nabl) : "Not NABL-accredited") + '</div></div><button class="cn-ghost" data-x="lout">Sign out</button></div>' +
      '<div class="cn-kpis">' + kpi(mine.filter(function (t) { return t.status === "Ordered"; }).length, "To collect") + kpi(mine.filter(function (t) { return t.status === "Ordered" && t.mode === "home"; }).length, "Home collections") + kpi(mine.filter(function (t) { return t.status === "Sample collected"; }).length, "Results to enter", "warn") + kpi(mine.filter(function (t) { return t.repDate === T; }).length, "Reports released today") + kpi(mine.filter(function (t) { return t.crit; }).length, "Critical values", mine.some(function (t) { return t.crit; }) ? "bad" : "") + "</div>" +
      '<h2 class="cn-h2">Work list</h2>' + (mine.length ? '<div class="cn-tbl"><table><tr><th>Patient</th><th>Test</th><th>Collection</th><th>Status</th><th></th></tr>' + mine.slice().reverse().map(row).join("") + "</table></div>" : '<div class="cn-empty">No orders yet. Tests booked at your lab appear here.</div>');
  }
  function vEnter() {
    var t = DB.tests.filter(function (x) { return x.id === S.enter; })[0], def = TESTS[t.code];
    return '<button class="cn-back" data-x="lentback">← Work list</button><h2 class="cn-h2">' + esc(def.n) + " — " + esc(t.pname) + " (" + esc(t.age) + " yrs, " + esc(t.sex) + ')</h2><div class="cn-mini">Sample ' + esc(t.sid) + "</div>" + card('<table class="rx-mt"><tr><th>Parameter</th><th>Result</th><th>Unit</th><th>Normal range</th></tr>' + def.f.map(function (f, i) { var r = f[2] === "num" ? rangeOf(f, t.sex) : null; return "<tr><td>" + esc(f[0]) + "</td><td>" + (f[2] === "num" ? '<input type="number" step="any" id="lv-' + i + '" style="width:110px">' : f[2] === "sel" ? '<select id="lv-' + i + '">' + f[3].map(function (o) { return "<option>" + esc(o) + "</option>"; }).join("") + "</select>" : '<textarea id="lv-' + i + '" rows="2" style="width:100%"></textarea>') + "</td><td>" + esc(f[1]) + "</td><td>" + (r ? r[0] + " – " + r[1] : "") + "</td></tr>"; }).join("") + '</table><label class="cn-lab">Remark<input id="lv-rem"></label><div class="cn-acts"><button class="cn-btn" data-x="lrel">Verify & release report</button></div><div class="cn-mini">Values outside the range are flagged automatically; critical values alert the ordering doctor.</div>');
  }

  /* -------------------------------- events -------------------------------- */
  function onClick(e) {
    var t = e.target.closest("[data-x]"); if (!t) return;
    var a = t.getAttribute("data-x"), id = t.getAttribute("data-id"), v = t.getAttribute("data-v");
    if ((t.tagName === "SELECT" || t.tagName === "INPUT") && t.type !== "button") return;
    if (a === "close") return close();
    if (a === "tab") { S.tab = v; S.rxView = S.report = S.enter = S.open = null; S.emergency = false; render(); return top(); }
    if (a === "more") { S.n += 24; return render(); }
    var d = CD();
    if (a === "cpick") { d.pid = v; if (v !== "other") { var m = ((care().fam || {}).members || []).filter(function (x) { return x.id === v; })[0]; if (m) { d.name = m.name; d.age = m.age; d.sex = m.sex; d.mobile = (care().fam || {}).mobile || d.mobile; if (m.preg && d.sym.indexOf("preg") < 0) d.sym.push("preg"); } } else { d.name = ""; d.age = ""; } save(); return render(); }
    if (a === "csym") { var i = d.sym.indexOf(v); if (i >= 0) d.sym.splice(i, 1); else d.sym.push(v); d.spec = ""; save(); return render(); }
    if (a === "cspec") { d.spec = v; save(); return render(); }
    if (a === "cday") { d.day = +v; d.slot = ""; save(); return render(); }
    if (a === "cslot") { d.slot = v; save(); return render(); }
    if (a === "sosback") { S.emergency = false; return render(); }
    if (a === "cback") { S.cw = Math.max(0, (S.cw || 0) - 1); render(); return top(); }
    if (a === "cnext") {
      var st = S.cw || 0;
      if (st === 0 && (!d.name || !d.age)) return toast("Please give the patient's name and age.");
      if (st === 1) { d.red = [].slice.call(document.querySelectorAll(".rx-red:checked")).map(function (c) { return c.value; }); save(); if (d.red.length) { S.emergency = true; render(); return top(); } if (!d.sym.length) return toast("Choose at least one problem."); }
      if (st === 3 && !d.slot) return toast("Choose a time.");
      S.cw = st + 1; save(); render(); return top();
    }
    if (a === "cbook") {
      if (!val("rx-consent")) return toast("Please tick the consent box.");
      var c = { id: uid("c"), name: d.name, age: d.age, sex: d.sex, mobile: d.mobile, sym: d.sym.slice(), symText: d.sym.map(function (k) { return (SYM.filter(function (s) { return s[0] === k; })[0] || [k, k])[1].replace(/^\S+\s/, ""); }).join(", "), dur: d.dur, sev: d.sev, temp: d.temp, note: d.note, spec: d.spec, mode: d.mode, lang: d.lang, where: d.where, date: addDays(+d.day), slot: d.slot, status: "Booked", booked: ymd(today()) };
      DB.consults.push(c); DB.cdraft = null; S.cw = 0; S.tab = "mine"; save(); render(); top(); return toast("Booked for " + fmt(c.date) + " at " + c.slot + ". Token " + short(c.id) + ".");
    }
    if (a === "ccancel") { DB.consults.forEach(function (c) { if (c.id === id) c.status = "Cancelled"; }); save(); return render(); }
    if (a === "rxview") { S.rxView = id; render(); return top(); }
    if (a === "rxback") { S.rxView = null; return render(); }
    if (a === "rxprint") return printHTML(rxHTML(DB.rx.filter(function (r) { return r.id === id; })[0]));
    if (a === "gopharm") { open("pharmacy", "send"); return; }
    if (a === "golab") { open("lab", "tests"); return; }
    if (a === "goconsult") { open("consult", "new"); return; }
    // doctor
    if (a === "ddemo") { DB.doc = demoDoctor(); save(); return render(); }
    if (a === "dreg") { if (!val("rd-n")) return toast("Please write your name."); DB.doc = { name: val("rd-n"), dq: val("rd-q"), spec: val("rd-s"), hpr: val("rd-h"), langs: val("rd-l") }; save(); return render(); }
    if (a === "dout") { DB.doc = null; save(); return render(); }
    if (a === "dstart") { S.open = id; S.note = null; DB.consults.forEach(function (c) { if (c.id === id) c.status = "In consultation"; }); save(); render(); return top(); }
    if (a === "dback") { S.open = null; render(); return top(); }
    if (a === "madd") { var nm = val("rm-n"); if (!nm) return toast("Type a medicine name."); var isN = nlem().some(function (m) { return m[0].toLowerCase() === nm.toLowerCase(); }); S.note.meds.push({ n: nm, dose: val("rm-d"), fq: val("rm-f"), days: val("rm-days"), ins: val("rm-i"), nlem: isN }); return render(); }
    if (a === "mrm") { S.note.meds.splice(+t.getAttribute("data-i"), 1); return render(); }
    if (a === "ttog") { var ti = S.note.tests.indexOf(v); if (ti >= 0) S.note.tests.splice(ti, 1); else S.note.tests.push(v); return render(); }
    if (a === "issue") {
      var n = S.note, cc = DB.consults.filter(function (x) { return x.id === S.open; })[0];
      if (!n.dx) return toast("Write a diagnosis.");
      if (!n.meds.length && !n.tests.length && !n.advice) return toast("Add medicines, tests or advice.");
      var rx = { id: uid("rx"), cid: cc.id, date: ymd(today()), doctor: DB.doc.name, dq: DB.doc.dq, spec: DB.doc.spec, hpr: DB.doc.hpr, cc: n.cc, find: [n.find, n.bp && "BP " + n.bp, n.spo2 && "SpO₂ " + n.spo2 + "%"].filter(Boolean).join("; "), dx: n.dx, meds: n.meds, tests: n.tests, advice: n.advice, follow: n.follow ? addDays(+n.follow) : "", ref: n.ref };
      DB.rx.push(rx); cc.status = "Completed"; S.open = null; S.note = null; save(); render(); top(); return toast("e-Prescription " + short(rx.id) + " issued. The patient can now send it to a pharmacy" + (rx.tests.length ? " and book tests." : "."));
    }
    if (a === "seenrep") { DB.tests.forEach(function (x) { if (x.id === id) x.seen = 1; }); save(); return render(); }
    // pharmacy
    if (a === "pdemo") { DB.myPharm = demoPharm(); save(); return render(); }
    if (a === "pdemo2") { DB.pharm = demoPharm(); if (!DB.myPharm) DB.myPharm = DB.pharm; save(); return render(); }
    if (a === "preg") { if (!val("rp-n") || !val("rp-l")) return toast("Name and drug licence number are needed."); DB.pharm = { id: uid("ph"), name: val("rp-n"), lic: val("rp-l"), reg: val("rp-r"), d: val("rp-d") }; save(); return render(); }
    if (a === "pout") { DB.pharm = null; save(); return render(); }
    if (a === "pick") { var k = t.getAttribute("data-k"), pl = places(k).filter(function (p) { return p.id === id; })[0]; if (pl) { if (k === "pharm") DB.myPharm = pl; else DB.myLab = pl; save(); toast("Chosen: " + pl.name); S.tab = k === "pharm" ? "send" : "tests"; render(); top(); } return; }
    if (a === "psend") {
      var r = DB.rx.filter(function (x) { return x.id === id; })[0], cs = DB.consults.filter(function (x) { return x.id === r.cid; })[0] || {}, mode = val("po-m-" + id);
      if (mode === "delivery" && !val("po-a-" + id)) return toast("Write the delivery address.");
      DB.orders.push({ id: uid("o"), rxid: id, pid: DB.myPharm.id, pname: DB.myPharm.name, patient: cs.name, mode: mode, addr: val("po-a-" + id), status: "Sent", time: nowHM() + ", " + fmt(ymd(today())), items: r.meds.map(function (m) { return { n: m.n, dose: m.dose, fq: m.fq, days: m.days, av: "yes" }; }) });
      save(); render(); return toast("Sent to " + DB.myPharm.name + ".");
    }
    if (a === "pst") { DB.orders.forEach(function (o) { if (o.id === id) { o.status = v; o.total = o.items.reduce(function (s, it) { return s + (+it.pr || 0); }, 0) || ""; if (v === "Picked up" || v === "Delivered") o.done = ymd(today()); } }); save(); render(); return toast(v === "Ready" ? "Patient notified: medicines ready." : "Status: " + v); }
    if (a === "plog") { var rows = [["Date", "Patient", "e-Rx", "Medicine", "Dose", "When", "Days", "Stock", "Substitute", "Price"]]; DB.orders.filter(function (o) { return DB.pharm && o.pid === DB.pharm.id && o.done; }).forEach(function (o) { o.items.forEach(function (it) { rows.push([o.done, o.patient, short(o.rxid), it.n, it.dose, it.fq, it.days, it.av, it.sub || "", it.pr || ""]); }); }); return download("dispensing-log.csv", "text/csv", rows.map(function (r) { return r.map(function (c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(","); }).join("\n")); }
    // lab
    if (a === "ldemo") { DB.myLab = demoLab(); save(); return render(); }
    if (a === "ldemo2") { DB.lab = demoLab(); if (!DB.myLab) DB.myLab = DB.lab; save(); return render(); }
    if (a === "lreg") { if (!val("rl-n")) return toast("Lab name is needed."); DB.lab = { id: uid("lb"), name: val("rl-n"), nabl: val("rl-c"), d: val("rl-d") }; save(); return render(); }
    if (a === "lout") { DB.lab = null; save(); return render(); }
    if (a === "lbook") {
      var r2 = DB.rx.filter(function (x) { return x.id === id; })[0], c2 = DB.consults.filter(function (x) { return x.id === r2.cid; })[0] || {}, md = val("lb-m-" + id);
      if (md === "home" && !val("lb-a-" + id)) return toast("Write the address for home collection.");
      r2.tests.forEach(function (k) { if (!DB.tests.some(function (x) { return x.rxid === id && x.code === k; })) DB.tests.push({ id: uid("t"), rxid: id, code: k, pname: c2.name, age: c2.age, sex: c2.sex === "M" ? "M" : "F", doctor: r2.doctor, lid: DB.myLab.id, lab: DB.myLab.name, nabl: DB.myLab.nabl || "", mode: md, addr: val("lb-a-" + id), when: addDays(+val("lb-d-" + id)), slot: val("lb-t-" + id), status: "Ordered", vals: [] }); });
      save(); render(); return toast("Booked at " + DB.myLab.name + ".");
    }
    if (a === "lcol") { DB.tests.forEach(function (x) { if (x.id === id) { x.status = "Sample collected"; x.sid = "S" + short(uid("")); x.colDate = ymd(today()); } }); save(); return render(); }
    if (a === "lent") { S.enter = id; render(); return top(); }
    if (a === "lentback") { S.enter = null; return render(); }
    if (a === "lrel") {
      var tt = DB.tests.filter(function (x) { return x.id === S.enter; })[0], def = TESTS[tt.code];
      var vals = def.f.map(function (f, i) { return val("lv-" + i); });
      if (def.f.some(function (f, i) { return f[2] === "num" && vals[i] === ""; })) return toast("Enter every value.");
      tt.vals = vals; tt.remark = val("lv-rem"); tt.status = "Report ready"; tt.repDate = ymd(today()); judge(tt); S.enter = null; save(); render(); top();
      return toast(tt.crit ? "Released. CRITICAL value — doctor alerted." : "Report released to patient and doctor.");
    }
    if (a === "rep") { S.report = id; render(); return top(); }
    if (a === "repback") { S.report = null; return render(); }
    if (a === "repprint") { var rr = document.querySelector("#rx-root .rx-paper"); return printHTML(rr ? rr.outerHTML : ""); }
  }
  function onChange(e) {
    var t = e.target, a = t.getAttribute("data-x");
    if (t.hasAttribute("data-cd")) { CD()[t.getAttribute("data-cd")] = t.value; save(); if (t.type === "radio") render(); return; }
    if (t.hasAttribute("data-nt") && S.note) { S.note[t.getAttribute("data-nt")] = t.value; return; }
    if (a === "fd") { S.d = t.value; S.n = 24; return render(); }
    if (a === "pav" || a === "psub" || a === "ppr") { var o = DB.orders.filter(function (x) { return x.id === t.getAttribute("data-id"); })[0], it = o.items[+t.getAttribute("data-i")]; if (a === "pav") it.av = t.value; if (a === "psub") it.sub = t.value; if (a === "ppr") it.pr = t.value; save(); }
  }
  function onInput(e) {
    var t = e.target;
    if (t.hasAttribute("data-cd") && t.type !== "radio") { CD()[t.getAttribute("data-cd")] = t.value; save(); return; }
    if (t.hasAttribute("data-nt") && S.note) { S.note[t.getAttribute("data-nt")] = t.value; return; }
    if (t.getAttribute("data-x") === "fq") { S.q = t.value; S.n = 24; clearTimeout(onInput.tm); onInput.tm = setTimeout(function () { var p = t.selectionStart; render(); var n = document.querySelector('#rx-root [data-x="fq"]'); if (n) { n.focus(); try { n.setSelectionRange(p, p); } catch (x) {} } }, 300); }
  }

  /* ------------------------------ open/close ------------------------------ */
  function open(mod, tab) { DB = load(); ["consults", "rx", "orders", "tests"].forEach(function (k) { DB[k] = DB[k] || []; }); S.mod = mod; S.tab = tab || MODS[mod][2][0][0]; S.rxView = S.report = S.enter = S.open = null; S.emergency = false; S.q = ""; S.d = ""; S.n = 24; var r = root(); r.classList.add("on"); document.documentElement.style.overflow = "hidden"; ensureMH().then(function () { if (r.classList.contains("on")) render(); }); render(); top(); }
  function close() { var r = document.getElementById("rx-root"); if (r) r.classList.remove("on"); document.documentElement.style.overflow = ""; }
  window.openConsult = function (t) { open("consult", t); };
  window.openPharmacy = function (t) { open("pharmacy", t); };
  window.openLab = function (t) { open("lab", t); };
  document.addEventListener("keydown", function (e) { var r = document.getElementById("rx-root"); if (e.key === "Escape" && r && r.classList.contains("on")) close(); });

  /* -------------------------------- styles -------------------------------- */
  var css = document.createElement("style");
  css.textContent = [
    "#rx-root{position:fixed;inset:0;z-index:99998;display:none;background:rgba(15,23,42,.5);backdrop-filter:blur(3px)}#rx-root.on{display:flex;justify-content:center}",
    "#rx-root .rx-top{background:#1E3A8A!important}#rx-root .cn-hero.rx-hero{background:linear-gradient(135deg,#1E3A8A,#3B5BDB)!important}#rx-root .cn-hero.rx-hero2{background:linear-gradient(135deg,#065F46,#059669)!important}#rx-root .cn-hero.rx-hero3{background:linear-gradient(135deg,#6D28D9,#8B5CF6)!important}",
    "#rx-root h2{font-family:'Source Sans 3',system-ui,sans-serif!important;font-weight:700!important;letter-spacing:0!important}#rx-root .cn-hero h2{color:#fff!important;margin:4px 0 6px;font-size:24px}#rx-root .cn-h2{color:#14213D!important;font-size:18px;margin:20px 0 10px}#rx-root .cn-h2.m0{margin:2px 0}",
    "#rx-root input,#rx-root select,#rx-root textarea{border:1px solid #D7E0EC;border-radius:10px;padding:8px 10px;font:14px inherit;font-family:inherit;background:#fff;color:#14213D;max-width:100%}",
    "#rx-root .cn-btn{display:inline-block;background:#fff!important;color:#111827!important;border:1.5px solid #1F2937!important;box-shadow:0 2px 0 #1F2937!important;border-radius:12px;padding:11px 18px;font:700 14.5px inherit;font-family:inherit;cursor:pointer;text-decoration:none}#rx-root .cn-btn.sm{padding:8px 13px;font-size:13.5px}",
    "#rx-root .cn-ghost{display:inline-block;background:#fff!important;color:#1F2937!important;border:1px solid #D1D5DB!important;border-radius:10px;padding:8px 12px;font:600 13.5px inherit;font-family:inherit;cursor:pointer;text-decoration:none}#rx-root .cn-ghost.sm{padding:5px 9px;font-size:12.5px}",
    "#rx-root .cn-tabs button.on{color:#111827!important;border-bottom:3px solid #1F2937!important;font-weight:700!important}#rx-root .cn-chip.on{background:#F3F4F6!important;border:2px solid #1F2937!important;color:#111827!important}",
    ".cn-chips.wrap{flex-wrap:wrap;overflow:visible}.cn-opts{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:6px;margin-bottom:6px}.cn-opt{display:flex;gap:8px;align-items:flex-start;border:1px solid #D7E0EC;border-radius:10px;padding:10px 12px;font-size:14px;cursor:pointer;background:#fff}.cn-opt.on{border:2px solid #1F2937;background:#F3F4F6}.cn-opt small{display:block;color:#5B6B86;font-size:12px}",
    ".cn-slots{display:grid;grid-template-columns:repeat(auto-fill,minmax(84px,1fr));gap:6px;margin:10px 0}.cn-slot{border:1px solid #D7E0EC;background:#fff;border-radius:10px;padding:9px;font:600 14px inherit;font-family:inherit;cursor:pointer}#rx-root .cn-slot.on{border:2px solid #1F2937!important;background:#F3F4F6!important}.cn-slot[disabled]{opacity:.35;cursor:not-allowed;text-decoration:line-through}",
    ".rx-mt{width:100%;border-collapse:collapse;font-size:13.5px;margin:6px 0}.rx-mt th{text-align:left;font-size:12px;color:#5B6B86;background:#F7F9FC;padding:6px 8px}.rx-mt td{padding:6px 8px;border-top:1px solid #EEF2F7;vertical-align:top}.rx-mt input,.rx-mt select{padding:5px 7px!important;font-size:13px!important}",
    ".rx-paper{max-width:820px;margin:8px 0;font-family:'Source Sans 3',system-ui,sans-serif!important}.rx-paper hr{border:0;border-top:1px solid #E5E7EB;margin:8px 0}.rx-ul{margin:6px 0;padding-left:18px;font-size:14px;line-height:1.6}",
    ".rx-track{display:flex;gap:4px;flex-wrap:wrap;margin:8px 0}.rx-track span{flex:1;min-width:90px;text-align:center;font-size:12px;font-weight:600;padding:6px 4px;border-radius:8px;background:#EEF2F7;color:#6B7280}.rx-track span.on{background:#DCFCE7;color:#137333}",
    ".rx-sos{font-size:15px}.rx-note{background:#EEF4FE}",
    "#rx-print{display:none}@media print{html.rx-printing body>*:not(#rx-print){display:none!important}html.rx-printing #rx-print{display:block!important}}"
  ].join("");
  document.head.appendChild(css);

  /* ------------- launch buttons on the existing service pages ------------- */
  var HOOK = [[/^e-Consultation/i, "🩺  Open e-Consultation: book a doctor, prescriptions & doctor desk  →", "consult"], [/^Pharmacies$/i, "💊  Open Pharmacy: send e-prescription, delivery & pharmacist desk  →", "pharmacy"], [/^Pathology labs$/i, "🧪  Open Labs: book tests, reports & lab desk  →", "lab"]];
  function inject() {
    var hs = document.querySelectorAll("h1,h2,h3");
    for (var i = 0; i < hs.length; i++) {
      var tx = hs[i].textContent.trim(), h = null; HOOK.forEach(function (x) { if (x[0].test(tx)) h = x; });
      if (h && !hs[i].closest("#rx-root") && hs[i].parentElement && !hs[i].parentElement.querySelector(".rx-launch")) {
        var b = document.createElement("button"); b.className = "cn-launch rx-launch"; b.textContent = h[1]; b.setAttribute("data-mod", h[2]);
        b.addEventListener("click", function (ev) { ev.preventDefault(); ev.stopPropagation(); open(this.getAttribute("data-mod")); });
        (hs[i].nextElementSibling || hs[i]).insertAdjacentElement("afterend", b);
      }
    }
  }
  var sch = false, mo = new MutationObserver(function () { if (sch) return; sch = true; requestAnimationFrame(function () { sch = false; inject(); }); });
  if (document.body) mo.observe(document.body, { childList: true, subtree: true });
  inject();
})();
