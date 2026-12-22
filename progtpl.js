/* ============================================================================
   Government programme template + three programmes built on it:
     NP-NCD (BP, diabetes, oral / breast / cervical cancer)   key: npncd
     TB Elimination (NTEP)                                     key: ntep
     Immunization (UIP)                                        key: immun

   Every programme has the same four views, driven by a config object:
     1. For me (citizen)     self-check -> result -> what to do, free entitlements
     2. ASHA / ANM (field)   village register, due list, screening / visit form,
                             automatic status, next due date, referral
     3. Facility (MO / CHO)  people needing a doctor's action: confirm, start
                             treatment, record follow-up, outcome
     4. Officer              coverage by village, cascade, drop-outs, CSV
   Add a new programme by adding one config to PROGS.

   window.openProgramme("npncd" | "ntep" | "immun", tab)
   Storage: localStorage "bh-prog-v1". Demo village data is marked.
   ========================================================================== */
(function () {
  "use strict";
  if (window.__bhProg) return; window.__bhProg = 1;

  var KEY = "bh-prog-v1";
  function load() { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch (e) { return {}; } }
  var DB = load();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(DB)); } catch (e) {} }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function uid(p) { return (p || "x") + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); }
  function ymd(d) { var p = function (n) { return (n < 10 ? "0" : "") + n; }; return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()); }
  function today() { var d = new Date(); d.setHours(0, 0, 0, 0); return d; }
  function T() { return ymd(today()); }
  function addDays(n, from) { var d = from ? new Date(from + "T00:00:00") : today(); d.setDate(d.getDate() + n); return ymd(d); }
  function days(a, b) { return Math.round((new Date(b + "T00:00:00") - new Date(a + "T00:00:00")) / 864e5); }
  function fmt(s) { if (!s) return "—"; return new Date(s + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "2-digit" }); }
  function pct(a, b) { return b ? Math.round(a / b * 100) + "%" : "—"; }

  var VILLAGES = ["Supe", "Morgaon", "Jalgaon Supe", "Karkhel", "Ambi"];
  var NAMES_F = ["Sunita", "Vithabai", "Laxmi", "Kavita", "Pooja", "Ruksana", "Sangita", "Meena", "Shobha", "Anita", "Rekha", "Asha"];
  var NAMES_M = ["Ramesh", "Kisan", "Ganpat", "Shaikh Anwar", "Dattatray", "Mahesh", "Rahul", "Sopan", "Bhausaheb", "Vijay", "Sunil", "Prakash"];
  var SUR = ["Jadhav", "Pawar", "More", "Shinde", "Kale", "Gaikwad", "Bhosale", "Salunkhe", "Kamble", "Deshmukh"];
  function rnd(a, b) { return a + Math.floor(Math.random() * (b - a + 1)); }
  function pick(a) { return a[rnd(0, a.length - 1)]; }

  /* ============================ PROGRAMME CONFIGS ========================== */
  var UIP = [["Birth", 0, "BCG, OPV-0, Hep B"], ["6 weeks", 42, "OPV-1, Penta-1, Rota-1, fIPV-1, PCV-1"], ["10 weeks", 70, "OPV-2, Penta-2, Rota-2"], ["14 weeks", 98, "OPV-3, Penta-3, Rota-3, fIPV-2, PCV-2"], ["9 months", 270, "MR-1, PCV booster, fIPV-3 (+ JE-1)"], ["16 months", 480, "MR-2, DPT booster-1, OPV booster (+ JE-2)"], ["5 years", 1825, "DPT booster-2"], ["10 years", 3650, "Td"], ["16 years", 5840, "Td"]];

  var PROGS = {
    /* ------------------------------- NP-NCD ------------------------------- */
    npncd: {
      title: "NCD programme (NP-NCD)", sub: "BP, diabetes and oral, breast & cervical cancer — free screening and treatment", color: "#0E7490", hero: "linear-gradient(135deg,#155E75,#0891B2)",
      who: "Everyone aged 30 years and above",
      facts: [["Free screening", "BP, blood sugar and oral cancer for all 30+; breast and cervical cancer for women — at the Ayushman Arogya Mandir"], ["Free medicines", "BP and diabetes medicines every month from the Arogya Mandir"], ["Risk form", "Community Based Assessment Checklist (CBAC) filled by the ASHA at home"], ["Follow-up", "Monthly check and refill for people on treatment"]],
      check: {
        intro: "Answer 6 questions from the national risk checklist (CBAC). It takes 1 minute.",
        q: [["age", "Your age", [["30–39 years", 0], ["40–49 years", 1], ["50 years or more", 2]]], ["tob", "Do you smoke or use gutka / khaini?", [["Never", 0], ["In the past, or sometimes now", 1], ["Daily", 2]]], ["alc", "Do you drink alcohol daily?", [["No", 0], ["Yes", 1]]], ["waist", "Waist size", [["Women ≤ 80 cm / men ≤ 90 cm", 0], ["Women 81–90 cm / men 91–100 cm", 1], ["Women > 90 cm / men > 100 cm", 2]]], ["act", "Physical activity (walking, farm work, exercise)", [["At least 150 minutes a week", 0], ["Less than 150 minutes a week", 1]]], ["fam", "Parents or brothers / sisters with high BP, diabetes or heart disease?", [["No", 0], ["Yes", 2]]]],
        signs: ["Breathlessness", "Cough for more than 2 weeks", "Blood in sputum", "Fever for more than 2 weeks", "Mouth ulcer / patch that has not healed in 2 weeks", "Difficulty opening the mouth", "Change in voice", "Lump in the breast", "Bleeding after menopause or after intercourse", "Blood-stained discharge from the nipple"],
        result: function (sc, sg) {
          var r = [];
          if (sg.length) r.push(["red", "See the doctor at the Arogya Mandir soon", "You have: " + sg.join(", ") + ". These need a doctor's check" + (sg.some(function (s) { return /Cough|sputum|Fever/.test(s); }) ? " — and a free TB test." : ".")]);
          if (sc > 4) r.push(["amber", "Higher risk (score " + sc + " of 11)", "A score above 4 means higher risk of BP, diabetes and heart disease. Get a free BP and sugar check at your Arogya Mandir this month."]);
          else r.push(["green", "Lower risk (score " + sc + " of 11)", "Good. Still get your free BP and sugar check once a year at the Arogya Mandir — everyone aged 30+ is screened."]);
          return r;
        },
        tips: ["Walk briskly 30 minutes, 5 days a week", "Less salt, sugar and oil; more vegetables and pulses", "Stop tobacco — ask the CHO for free quit support", "Keep the waist below 80 cm (women) / 90 cm (men)"]
      },
      statuses: ["Not screened", "Screened — normal", "Suspected — referred", "On treatment", "Controlled", "Missed follow-up"],
      regFields: [["sex", "Sex", ["F", "M"]], ["age", "Age", "num"]],
      visit: [["sys", "BP upper", "num"], ["dia", "BP lower", "num"], ["rbs", "Blood sugar (random, mg/dL)", "num"], ["oral", "Mouth check", ["Normal", "Suspicious patch / ulcer"]], ["breast", "Breast check (women)", ["Normal", "Lump / change", "Not done"]], ["via", "Cervical (VIA) — women 30–65", ["Not done", "Negative", "Positive"]]],
      assess: function (p, v) {
        var f = [], st = p.status === "On treatment" || p.status === "Controlled" ? p.status : "Screened — normal", nx = addDays(365);
        if (+v.sys >= 140 || +v.dia >= 90) f.push("BP " + v.sys + "/" + v.dia + (+v.sys >= 180 || +v.dia >= 110 ? " — very high, see doctor today" : " — high"));
        if (+v.rbs >= 140) f.push("Sugar " + v.rbs + " mg/dL — high");
        if (/Suspicious/.test(v.oral)) f.push("Mouth lesion");
        if (/Lump/.test(v.breast)) f.push("Breast lump");
        if (v.via === "Positive") f.push("VIA positive");
        if (p.status === "On treatment" || p.status === "Controlled") { var ok = (!v.sys || (+v.sys < 140 && +v.dia < 90)) && (!v.rbs || +v.rbs < 180); st = ok ? "Controlled" : "On treatment"; nx = addDays(30); }
        else if (f.length) { st = "Suspected — referred"; nx = addDays(7); }
        return { status: st, next: nx, flags: f, refer: f.length && st === "Suspected — referred" ? "Medical Officer at PHC (confirm BP / sugar); cancer suspicion to CHC / district hospital" : "" };
      },
      fac: [["Suspected — referred", [["Confirm & start treatment", "On treatment", 30, "Medicines given for 30 days"], ["Not confirmed — normal", "Screened — normal", 365, ""]]], ["On treatment", [["Monthly review & refill", "On treatment", 30, ""], ["Now controlled", "Controlled", 30, ""]]], ["Missed follow-up", [["Came back — refill", "On treatment", 30, ""]]]],
      kpi: function (L) { var s = function (x) { return L.filter(function (p) { return p.status === x; }).length; }, scr = L.length - s("Not screened"); return [[L.length, "People 30+ registered"], [pct(scr, L.length), "Screened"], [s("Suspected — referred"), "Suspected, to confirm", "warn"], [s("On treatment") + s("Controlled"), "On treatment"], [pct(s("Controlled"), s("On treatment") + s("Controlled")), "Controlled"], [s("Missed follow-up"), "Missed follow-up", "bad"]]; },
      cascade: [["Registered (30+)", function () { return true; }], ["Screened", function (p) { return p.status !== "Not screened"; }], ["Found high BP / sugar / cancer sign", function (p) { return /Suspected|treatment|Controlled|Missed/.test(p.status); }], ["Put on treatment", function (p) { return /treatment|Controlled|Missed/.test(p.status); }], ["Controlled", function (p) { return p.status === "Controlled"; }]],
      seed: function () { var out = []; for (var i = 0; i < 40; i++) { var F = Math.random() < .5, age = rnd(30, 78), st = pick(["Not screened", "Not screened", "Screened — normal", "Screened — normal", "Suspected — referred", "On treatment", "On treatment", "Controlled", "Missed follow-up"]); out.push({ id: uid("p"), name: (F ? pick(NAMES_F) : pick(NAMES_M)) + " " + pick(SUR), sex: F ? "F" : "M", age: age, village: pick(VILLAGES), status: st, next: st === "Not screened" ? T() : st === "Missed follow-up" ? addDays(-rnd(8, 40)) : addDays(rnd(-3, 25)), ev: [], demo: 1 }); } return out; },
      links: [["NCD portal (national)", "https://ncd.mohfw.gov.in/"]]
    },

    /* --------------------------------- TB --------------------------------- */
    ntep: {
      title: "TB Elimination (NTEP)", sub: "Free TB test, free treatment and ₹1,000 a month nutrition support", color: "#7C2D12", hero: "linear-gradient(135deg,#7C2D12,#C2410C)",
      who: "Anyone with TB symptoms, and family members of TB patients",
      facts: [["Free test", "Sputum test (NAAT) and chest X-ray free at government facilities; sample transport from the Arogya Mandir"], ["Free treatment", "Full course of TB medicines free, usually 6 months for drug-sensitive TB"], ["Ni-kshay Poshan Yojana", "₹1,000 per month for every notified TB patient for the whole treatment, paid to the bank account (from 1 Nov 2024)"], ["Ni-kshay Mitra", "Community donors give extra nutrition, tests and job support"]],
      check: {
        intro: "Check for TB symptoms. TB is curable and the test and treatment are free.",
        q: [["contact", "Does anyone at home have TB now or in the last 2 years?", [["No", 0], ["Yes", 1]]], ["risk", "Do you have diabetes, HIV, or are you very thin / underweight?", [["No", 0], ["Yes", 1]]], ["smoke", "Do you smoke or drink alcohol daily?", [["No", 0], ["Yes", 1]]]],
        signs: ["Cough for 2 weeks or more", "Fever for 2 weeks or more", "Losing weight without trying", "Night sweats", "Blood in sputum", "Chest pain", "Swelling in the neck"],
        result: function (sc, sg) {
          var main = sg.filter(function (s) { return /Cough|Fever|weight|sweats|Blood/.test(s); });
          if (main.length) return [["red", "You may have TB — get a free test this week", "With " + main.join(", ").toLowerCase() + ", give a sputum sample at your Arogya Mandir / PHC. The test (NAAT) is free and the result comes in a few days."]];
          if (sc) return [["amber", "No symptoms now, but you are at higher risk", "Watch for cough or fever lasting 2 weeks. Family members of TB patients should be checked and may be offered free preventive treatment (TPT)."]];
          return [["green", "No TB symptoms", "If a cough or fever lasts 2 weeks or more, get a free TB test."]];
        },
        tips: ["Cover your mouth when coughing; open windows", "Eat protein: dal, eggs, milk, groundnuts", "Never stop TB medicines early — finish the full course", "Bring family members for a free check"]
      },
      statuses: ["Presumptive — test due", "Sample sent", "Not TB", "On treatment", "Treatment completed", "Lost to follow-up"],
      regFields: [["sex", "Sex", ["F", "M"]], ["age", "Age", "num"]],
      visit: [["sym", "Symptoms now", ["Cough 2+ weeks", "Fever 2+ weeks", "Weight loss", "None"]], ["test", "Test result", ["Not tested yet", "Sample sent", "MTB not detected", "MTB detected — rifampicin sensitive", "MTB detected — rifampicin resistant"]], ["doses", "Doses taken in the last 7 days (on treatment)", "num"], ["wt", "Weight (kg)", "num"], ["npy", "Ni-kshay Poshan (₹1,000/month)", ["Not applicable", "Bank linked — being paid", "Bank not linked"]], ["contacts", "Household contacts checked", "num"]],
      assess: function (p, v) {
        var f = [], st = p.status, nx = addDays(7), ref = "";
        if (v.test === "Sample sent") { st = "Sample sent"; nx = addDays(3); }
        else if (v.test === "MTB not detected") { st = "Not TB"; nx = ""; }
        else if (/MTB detected/.test(v.test) && st !== "On treatment") { st = "On treatment"; p.start = p.start || T(); f.push("TB confirmed — start treatment and notify on Ni-kshay"); if (/resistant/.test(v.test)) { f.push("Drug-resistant TB — refer to the district DR-TB centre"); ref = "District DR-TB centre"; } }
        else if (st === "Presumptive — test due" && v.sym && v.sym !== "None") { f.push("Give sputum sample this week"); nx = addDays(2); }
        if (st === "On treatment") { if (v.doses !== "" && +v.doses < 6) f.push("Missed " + (7 - +v.doses) + " dose(s) this week — counsel and visit again"); if (v.npy === "Bank not linked") f.push("Link bank account for ₹1,000/month"); if (v.contacts !== "" && +v.contacts === 0) f.push("Check household contacts"); nx = addDays(7); if (p.start && days(p.start, T()) >= 180) { st = "Treatment completed"; nx = ""; } }
        return { status: st, next: nx, flags: f, refer: ref || (st === "Presumptive — test due" ? "Sputum to PHC lab / NAAT site" : "") };
      },
      fac: [["Presumptive — test due", [["Sample collected & sent", "Sample sent", 3, ""]]], ["Sample sent", [["Result: TB — start treatment", "On treatment", 7, "Notified on Ni-kshay"], ["Result: not TB", "Not TB", 0, ""]]], ["On treatment", [["Monthly review (weight, side effects)", "On treatment", 30, ""], ["Treatment completed / cured", "Treatment completed", 0, ""], ["Stopped coming", "Lost to follow-up", 0, ""]]], ["Lost to follow-up", [["Traced & restarted", "On treatment", 7, ""]]]],
      kpi: function (L) { var s = function (x) { return L.filter(function (p) { return p.status === x; }).length; }; var tot = s("Treatment completed") + s("Lost to follow-up"); return [[L.length, "People in register"], [s("Presumptive — test due") + s("Sample sent"), "Tests pending", "warn"], [s("On treatment"), "On treatment"], [pct(s("Treatment completed"), tot), "Success (of those who finished)"], [s("Lost to follow-up"), "Lost to follow-up", "bad"]]; },
      cascade: [["People with symptoms", function () { return true; }], ["Tested", function (p) { return p.status !== "Presumptive — test due"; }], ["TB confirmed, treatment started", function (p) { return /treatment|completed|Lost/i.test(p.status); }], ["Treatment completed", function (p) { return p.status === "Treatment completed"; }]],
      seed: function () { var out = []; for (var i = 0; i < 18; i++) { var F = Math.random() < .4, st = pick(["Presumptive — test due", "Sample sent", "Not TB", "On treatment", "On treatment", "On treatment", "Treatment completed", "Lost to follow-up"]); out.push({ id: uid("p"), name: (F ? pick(NAMES_F) : pick(NAMES_M)) + " " + pick(SUR), sex: F ? "F" : "M", age: rnd(16, 70), village: pick(VILLAGES), status: st, start: st === "On treatment" ? addDays(-rnd(10, 160)) : "", next: st === "Not TB" || st === "Treatment completed" ? "" : addDays(rnd(-10, 6)), ev: [], demo: 1 }); } return out; },
      links: [["Ni-kshay portal", "https://www.nikshay.in/"]]
    },

    /* ---------------------------- IMMUNIZATION ---------------------------- */
    immun: {
      title: "Immunization (UIP)", sub: "Free vaccines for every child and pregnant woman — sessions, due lists, drop-outs", color: "#4338CA", hero: "linear-gradient(135deg,#3730A3,#6366F1)",
      who: "Every child from birth to 16 years, and every pregnant woman",
      facts: [["Free vaccines", "Against 12 diseases under the Universal Immunization Programme, at Arogya Mandirs, Anganwadis and sessions"], ["Digital record", "U-WIN records every vaccination for pregnant women and children (birth to 16 years); self-registration on the U-WIN app or portal"], ["Session day", "Each village has a fixed immunisation session day — ask your ANM / ASHA"], ["After the injection", "Mild fever or pain is common; go to the centre at once if the child has fits, very high fever or difficulty breathing"]],
      check: { child: true },
      statuses: ["Due now", "Up to date", "Overdue", "Fully immunised (1 year)", "Drop-out (Penta-1, no Penta-3)"],
      regFields: [["sex", "Sex", ["F", "M"]], ["dob", "Date of birth", "date"]],
      visit: "vaccines",
      assess: function (p) { return immStatus(p); },
      fac: [],
      kpi: function (L) { var under1 = L.filter(function (p) { return ageD(p) >= 365 && ageD(p) < 730; }), full = under1.filter(function (p) { return (p.given || []).indexOf("9 months") >= 0; }), p1 = L.filter(function (p) { return (p.given || []).indexOf("6 weeks") >= 0; }), p3 = p1.filter(function (p) { return (p.given || []).indexOf("14 weeks") >= 0; }); var due = L.filter(function (p) { var s = immStatus(p).status; return s === "Due now" || s === "Overdue"; }).length; return [[L.length, "Children registered"], [due, "Due for next session", "warn"], [L.filter(function (p) { return immStatus(p).status === "Overdue"; }).length, "Overdue", "bad"], [pct(full.length, under1.length), "Fully immunised (age 1–2)"], [pct(p1.length - p3.length, p1.length), "Penta-1 → Penta-3 drop-out"], [L.filter(function (p) { return !(p.given || []).length && ageD(p) > 60; }).length, "Zero-dose children", "bad"]]; },
      cascade: ["Birth", "6 weeks", "10 weeks", "14 weeks", "9 months", "16 months"],
      seed: function () { var out = []; for (var i = 0; i < 30; i++) { var F = Math.random() < .5, ad = rnd(5, 900), g = []; UIP.forEach(function (u) { if (ad >= u[1] + rnd(0, 25) && Math.random() < .9 && (g.length === UIP.indexOf(u))) g.push(u[0]); }); if (i % 11 === 0) g = []; out.push({ id: uid("c"), name: "Baby of " + pick(NAMES_F) + " " + pick(SUR), sex: F ? "F" : "M", dob: addDays(-ad), village: pick(VILLAGES), given: g, ev: [], demo: 1 }); } return out; },
      links: [["U-WIN (vaccination records)", "https://uwin.mohfw.gov.in/"]]
    }
  };
  if (window.BH_PROGS_MORE) { var H = { addDays: addDays, T: T, days: days, fmt: fmt, uid: uid, rnd: rnd, pick: pick, pct: pct, VILLAGES: VILLAGES, NF: NAMES_F, NM: NAMES_M, SUR: SUR }; Object.keys(window.BH_PROGS_MORE).forEach(function (k) { if (k.indexOf("__") !== 0 && !PROGS[k]) PROGS[k] = window.BH_PROGS_MORE[k](H); }); }
  var SHORT = Object.assign({ npncd: "NCD", ntep: "TB", immun: "Vaccines" }, (window.BH_PROGS_MORE || {}).__short || {});
  function ageD(p) { return p.dob ? days(p.dob, T()) : 0; }
  function nextDose(p) { var g = p.given || []; for (var i = 0; i < UIP.length; i++) if (g.indexOf(UIP[i][0]) < 0) return UIP[i]; return null; }
  function immStatus(p) {
    var nd = nextDose(p), a = ageD(p), g = p.given || [];
    if (g.indexOf("6 weeks") >= 0 && g.indexOf("14 weeks") < 0 && a > 98 + 60) return { status: "Drop-out (Penta-1, no Penta-3)", next: T(), flags: ["Penta-3 missed — trace the family"], dose: nd };
    if (!nd) return { status: "Up to date", next: "", flags: [], dose: null };
    var due = addDays(nd[1], p.dob), late = days(due, T());
    if (late > 28) return { status: "Overdue", next: due, flags: [nd[0] + " overdue by " + late + " days"], dose: nd };
    if (late >= -7) return { status: "Due now", next: due, flags: [], dose: nd };
    if (g.indexOf("9 months") >= 0 && a < 730) return { status: "Fully immunised (1 year)", next: due, flags: [], dose: nd };
    return { status: "Up to date", next: due, flags: [], dose: nd };
  }
  function people(k) { DB.reg = DB.reg || {}; if (!DB.reg[k]) { DB.reg[k] = PROGS[k].seed(); save(); } return DB.reg[k]; }
  function refreshMissed(k, L) { if (k === "immun") return; L.forEach(function (p) { if (p.next && days(p.next, T()) > 7) { if (k === "npncd" && (p.status === "On treatment" || p.status === "Controlled")) p.status = "Missed follow-up"; if (k === "ntep" && p.status === "On treatment" && days(p.next, T()) > 30) p.status = "Lost to follow-up"; } }); }

  /* ------------------------------- UI shell -------------------------------- */
  var S = { k: "npncd", tab: "me", v: "", q: "", sel: null };
  function root() { var r = document.getElementById("pg-root"); if (!r) { r = document.createElement("div"); r.id = "pg-root"; r.innerHTML = '<div class="cn-shell" role="dialog"><header class="cn-top pg-top"><button class="cn-x0" data-p="close">←</button><div class="cn-top-t"><b></b><span></span></div><button class="cn-x0" data-p="close">✕</button></header><nav class="cn-tabs"></nav><div class="cn-body"></div></div>'; document.body.appendChild(r); r.addEventListener("click", onClick); r.addEventListener("change", onChange); r.addEventListener("input", onInput); } return r; }
  function render() {
    var r = root(), P = PROGS[S.k];
    r.querySelector(".pg-top").style.setProperty("background", P.color, "important");
    r.querySelector(".cn-top-t b").textContent = P.title; r.querySelector(".cn-top-t span").textContent = P.sub;
    r.querySelector(".cn-tabs").innerHTML = [["me", "🙋 For me"], ["field", "🏠 ASHA / ANM"], ["fac", S.k === "immun" ? "💉 Session day" : "🏥 Facility"], ["off", "📊 Officer"]].map(function (t) { return '<button class="' + (S.tab === t[0] ? "on" : "") + '" data-p="tab" data-v="' + t[0] + '">' + t[1] + "</button>"; }).join("") + '<span class="pg-sw"><label>Programme <select data-p="progsel">' + Object.keys(PROGS).map(function (k) { return '<option value="' + k + '"' + (S.k === k ? " selected" : "") + ">" + esc(SHORT[k] || PROGS[k].title) + "</option>"; }).join("") + "</select></label></span>";
    var L = people(S.k); refreshMissed(S.k, L);
    var h = S.tab === "me" ? vMe(P) : S.tab === "field" ? (S.sel ? vVisit(P, L) : vField(P, L)) : S.tab === "fac" ? (S.k === "immun" ? vSession(P, L) : vFac(P, L)) : vOff(P, L);
    r.querySelector(".cn-body").innerHTML = '<div class="cn-in">' + h + "</div>"; save();
  }
  function top() { var b = document.querySelector("#pg-root .cn-body"); if (b) b.scrollTop = 0; }
  function toast(t) { [].forEach.call(document.querySelectorAll("#pg-root .cn-toast"), function (x) { x.remove(); }); var d = document.createElement("div"); d.className = "cn-toast"; d.textContent = t; root().appendChild(d); setTimeout(function () { d.remove(); }, 2800); }
  function card(h, c) { return '<div class="cn-card ' + (c || "") + '">' + h + "</div>"; }
  function kpi(n, t, c) { return '<div class="cn-kpi ' + (c || "") + '"><b>' + n + "</b><span>" + t + "</span></div>"; }
  function pill(t, c) { return '<span class="cn-pill ' + (c || "") + '">' + esc(t) + "</span>"; }
  function val(id) { var e = document.getElementById(id); return e ? (e.type === "checkbox" ? e.checked : String(e.value).trim()) : ""; }
  var STC = { "Not screened": "", "Screened — normal": "green", "Suspected — referred": "amber", "On treatment": "blue", "Controlled": "green", "Missed follow-up": "red", "Presumptive — test due": "amber", "Sample sent": "blue", "Not TB": "green", "Treatment completed": "green", "Lost to follow-up": "red", "Due now": "amber", "Up to date": "green", "Overdue": "red", "Fully immunised (1 year)": "green", "Drop-out (Penta-1, no Penta-3)": "red" };
  function stc(st) { if (STC[st] != null) return STC[st]; return /Severe|Referred|Missed|Relapsed|Lost|Drop|Overdue|Disability|Positive|Refused|Without|Stopped|Skeletal|Suspicious|Goitre/i.test(st) ? "red" : /due|Suspect|Bitten|Fever|Wants|start|Moderate|Mild|watching|glasses|Cataract|support|Home-bound|date set|Low|evaluation|loss|infection|Cavities|Gum|Dental|on treatment|ongoing/i.test(st) ? "amber" : /Normal|Cured|completed|Operated|Recovered|Quit|Healthy|Improved|negative|Not leprosy|given|Adequate|suppressed|fitted|Safe|No fluorosis/i.test(st) ? "green" : "blue"; }
  function stOf(p) { return S.k === "immun" ? immStatus(p).status : p.status; }

  /* --------------------------------- citizen -------------------------------- */
  function vMe(P) {
    var h = '<section class="cn-hero pg-hero" style="background:' + P.hero + '!important"><div><div class="cn-eye">' + esc(P.title) + "</div><h2>" + esc(S.k === "npncd" ? "Check your risk of BP, diabetes and heart disease" : S.k === "ntep" ? "Could it be TB? Check in 1 minute" : S.k === "immun" ? "Is your child's vaccination up to date?" : P.sub) + "</h2><p>For: " + esc(P.who) + '.</p></div></section><div class="pg-facts">' + P.facts.map(function (f) { return "<div><b>" + esc(f[0]) + "</b><span>" + esc(f[1]) + "</span></div>"; }).join("") + "</div>";
    if (P.check.child) {
      var c = S.cc || {};
      h += card('<b>Check a child</b><div class="cn-row2"><label>Date of birth<input id="cc-d" type="date" value="' + esc(c.dob || "") + '"></label><label>Vaccines given so far<select id="cc-g">' + [["", "None yet"]].concat(UIP.map(function (u) { return [u[0], "Up to " + u[0]]; })).map(function (o) { return '<option value="' + o[0] + '"' + (c.upto === o[0] ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + '</select></label></div><button class="cn-btn sm" data-p="cc">Show schedule</button>');
      if (c.dob) { var idx = UIP.map(function (u) { return u[0]; }).indexOf(c.upto); h += '<div class="cn-tbl"><table><tr><th>Age</th><th>Vaccines</th><th>Due date</th><th>Status</th></tr>' + UIP.map(function (u, i) { var due = addDays(u[1], c.dob), dl = days(T(), due), st = i <= idx ? ["Given", "green"] : dl < -28 ? ["Overdue — go to the next session", "red"] : dl <= 7 ? ["Due now", "amber"] : ["Upcoming", ""]; return "<tr><td><b>" + u[0] + "</b></td><td>" + esc(u[2]) + "</td><td>" + fmt(due) + "</td><td>" + pill(st[0], st[1]) + "</td></tr>"; }).join("") + '</table></div><div class="cn-mini">Late doses can still be given — never restart the schedule. JE only in districts where it is used. Always follow the MCP card and your ANM.</div>'; }
    } else {
      var a = S.ans || {};
      h += card('<b>Self-check</b><div class="cn-mini">' + esc(P.check.intro) + "</div>" + P.check.q.map(function (q) { return '<div class="cn-sub">' + esc(q[1]) + '</div><div class="cn-chips wrap">' + q[2].map(function (o, i) { return '<button class="cn-chip' + (a[q[0]] === i ? " on" : "") + '" data-p="ans" data-q="' + q[0] + '" data-v="' + i + '">' + esc(o[0]) + "</button>"; }).join("") + "</div>"; }).join("") +
        (P.check.signs.length ? '<div class="cn-sub">Do you have any of these now?</div>' : "") + '<div class="cn-checks">' + P.check.signs.map(function (s) { return '<label class="cn-chk"><input type="checkbox" class="pg-sg" value="' + esc(s) + '"' + ((S.sg || []).indexOf(s) >= 0 ? " checked" : "") + "> " + esc(s) + "</label>"; }).join("") + '</div><button class="cn-btn" data-p="score">See my result</button>');
      if (S.res) h += S.res.map(function (r) { return '<div class="cn-alert ' + r[0] + '"><b>' + esc(r[1]) + "</b><br>" + esc(r[2]) + "</div>"; }).join("") + '<div class="cn-acts">' + (typeof window.openAAM === "function" ? '<button class="cn-btn sm" data-p="goaam">🎟️ Get a token at my Arogya Mandir</button>' : "") + (typeof window.openASHA === "function" ? '<button class="cn-ghost sm" data-p="goasha">🙋 Ask my ASHA to visit</button>' : "") + "</div>" + card("<b>What helps</b><ul class=\"rx-ul\">" + P.check.tips.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul>");
    }
    return h + '<div class="cn-mini">Official: ' + P.links.map(function (l) { return '<a href="' + l[1] + '" target="_blank" rel="noopener">' + esc(l[0]) + " ↗</a>"; }).join(" · ") + "</div>";
  }

  /* ---------------------------------- field ---------------------------------- */
  function vField(P, L) {
    var vs = S.v, q = S.q.toLowerCase();
    var list = L.filter(function (p) { return (!vs || p.village === vs) && (!q || p.name.toLowerCase().indexOf(q) >= 0); });
    var due = list.filter(function (p) { var st = stOf(p), nx = S.k === "immun" ? immStatus(p).next : p.next; return nx && nx <= addDays(7) && !/Not TB|Treatment completed|Up to date|Fully/.test(st); }).sort(function (a, b) { return ((S.k === "immun" ? immStatus(a).next : a.next) || "") < ((S.k === "immun" ? immStatus(b).next : b.next) || "") ? -1 : 1; });
    return '<div class="cn-row"><div><div class="cn-eye dark">ASHA / ANM register</div><h2 class="cn-h2 m0">' + esc(P.title) + '</h2><div class="cn-mini">Village cluster: ' + VILLAGES.join(", ") + '</div></div><button class="cn-btn sm" data-p="addp">+ Add person</button></div>' +
      (S.adding ? card('<div class="cn-row2"><label>Name<input id="np-n"></label><label>Village<select id="np-v">' + VILLAGES.map(function (v) { return "<option>" + v + "</option>"; }).join("") + "</select></label>" + P.regFields.map(function (f) { return "<label>" + f[1] + (Array.isArray(f[2]) ? '<select id="np-' + f[0] + '">' + f[2].map(function (o) { return "<option>" + o + "</option>"; }).join("") + "</select>" : '<input id="np-' + f[0] + '" type="' + (f[2] === "num" ? "number" : f[2]) + '">') + "</label>"; }).join("") + '</div><div class="cn-acts"><button class="cn-btn sm" data-p="savep">Save</button><button class="cn-ghost sm" data-p="canp">Cancel</button></div>') : "") +
      '<div class="cn-filters"><select data-p="vsel"><option value="">All villages</option>' + VILLAGES.map(function (v) { return "<option" + (vs === v ? " selected" : "") + ">" + v + "</option>"; }).join("") + '</select><input class="cn-in-q" data-p="q" placeholder="Search name" value="' + esc(S.q) + '"></div>' +
      '<h2 class="cn-h2">Due this week (' + due.length + ")</h2>" + (due.length ? '<div class="cn-plist">' + due.map(function (p) { return row(p, true); }).join("") + "</div>" : '<div class="cn-empty">Nobody due this week.</div>') +
      '<h2 class="cn-h2">Everyone (' + list.length + ')</h2><div class="cn-tbl"><table><tr><th>Name</th><th>Village</th><th>' + (S.k === "immun" ? "Age" : "Age / sex") + "</th><th>Status</th><th>Next</th><th></th></tr>" + list.map(function (p) { var st = stOf(p), nx = S.k === "immun" ? immStatus(p).next : p.next; return "<tr><td><b>" + esc(p.name) + "</b>" + (p.demo ? "" : "") + "</td><td>" + esc(p.village) + "</td><td>" + (S.k === "immun" ? Math.floor(ageD(p) / 30.4) + " mo" : esc(p.age + " " + p.sex)) + "</td><td>" + pill(st, stc(st)) + "</td><td>" + fmt(nx) + '</td><td><button class="cn-ghost sm" data-p="open" data-id="' + p.id + '">' + (S.k === "immun" ? "Record vaccine" : "Visit / record") + "</button></td></tr>"; }).join("") + "</table></div>";
  }
  function row(p) { var st = stOf(p), im = S.k === "immun" ? immStatus(p) : null, nx = im ? im.next : p.next, late = nx && days(nx, T()) > 0; return '<div class="cn-plan ' + (late ? "over" : "due") + '"><div class="cn-fac-b"><b>' + esc(p.name) + '</b> · ' + esc(p.village) + '<div class="cn-mini">' + pill(st, stc(st)) + " · " + (im && im.dose ? "Next: " + esc(im.dose[0] + " — " + im.dose[2]) + " · " : "") + "due " + fmt(nx) + (late ? " (" + days(nx, T()) + " days late)" : "") + '</div></div><div class="cn-acts"><button class="cn-btn sm" data-p="open" data-id="' + p.id + '">' + (S.k === "immun" ? "Record vaccine" : "Visit / record") + "</button></div></div>"; }
  function vVisit(P, L) {
    var p = L.filter(function (x) { return x.id === S.sel; })[0]; if (!p) { S.sel = null; return vField(P, L); }
    var h = '<button class="cn-back" data-p="back">← Register</button><h2 class="cn-h2">' + esc(p.name) + '</h2><div class="cn-mini">' + esc(p.village) + " · " + (p.dob ? "born " + fmt(p.dob) : esc(p.age + " yrs, " + p.sex)) + " · status " + pill(stOf(p), stc(stOf(p))) + "</div>";
    if (S.k === "immun") { var g = p.given || []; return h + card('<div class="cn-sub" style="margin-top:0">Tick the doses given today</div><div class="cn-checks">' + UIP.map(function (u) { var due = addDays(u[1], p.dob), has = g.indexOf(u[0]) >= 0; return '<label class="cn-chk"><input type="checkbox" class="pg-v" value="' + u[0] + '"' + (has ? " checked disabled" : "") + "> <b>" + u[0] + "</b> — " + esc(u[2]) + " <small>(due " + fmt(due) + ")</small></label>"; }).join("") + '</div><label class="cn-lab">Any reaction after the last dose (AEFI)?<select id="pv-aefi"><option>None</option><option>Mild fever / pain (common)</option><option>High fever, fits or breathing difficulty — report now</option></select></label><button class="cn-btn" data-p="savev">Save</button><div class="cn-mini">Record the same doses on U-WIN and the MCP card.</div>') + history(p); }
    return h + card(P.visit.map(function (f) { if (f[0] === "breast" || f[0] === "via") if (p.sex !== "F") return ""; return '<label class="cn-lab">' + esc(f[1]) + (Array.isArray(f[2]) ? '<select id="pv-' + f[0] + '">' + f[2].map(function (o) { return "<option>" + o + "</option>"; }).join("") + "</select>" : '<input id="pv-' + f[0] + '" type="number" step="any">') + "</label>"; }).join("") + '<div class="cn-acts"><button class="cn-btn" data-p="savev">Save & check</button></div>') + '<div id="pv-out">' + (S.lastRes ? resultBox(S.lastRes) : "") + "</div>" + history(p);
  }
  function resultBox(r) { return '<div class="cn-alert ' + (r.flags.length ? (r.refer ? "red" : "amber") : "green") + '"><b>Status: ' + esc(r.status) + "</b>" + (r.flags.length ? "<br>" + r.flags.map(esc).join("<br>") : "<br>No problems found.") + (r.refer ? "<br><b>Refer to:</b> " + esc(r.refer) : "") + (r.next ? "<br>Next visit: " + fmt(r.next) : "") + "</div>"; }
  function history(p) { return (p.ev || []).length ? '<h2 class="cn-h2">History</h2><div class="cn-tbl"><table><tr><th>Date</th><th>By</th><th>Recorded</th><th>Result</th></tr>' + p.ev.slice().reverse().map(function (e) { return "<tr><td>" + fmt(e.d) + "</td><td>" + esc(e.by) + "</td><td>" + esc(e.txt) + "</td><td>" + esc(e.res) + "</td></tr>"; }).join("") + "</table></div>" : ""; }

  /* --------------------------------- facility -------------------------------- */
  function vFac(P, L) {
    return '<div class="cn-eye dark">Facility (Medical Officer / CHO)</div><h2 class="cn-h2 m0">People who need a doctor\'s action</h2>' + P.fac.map(function (g) {
      var arr = L.filter(function (p) { return p.status === g[0]; });
      return '<h2 class="cn-h2">' + esc(g[0]) + " (" + arr.length + ")</h2>" + (arr.length ? '<div class="cn-tbl"><table><tr><th>Name</th><th>Village</th><th>Last finding</th><th>Due</th><th>Action</th></tr>' + arr.map(function (p) { var le = (p.ev || [])[p.ev.length - 1]; return "<tr" + (p.next && days(p.next, T()) > 0 ? ' class="cn-urg"' : "") + "><td><b>" + esc(p.name) + "</b><br><small>" + esc(p.age + " " + p.sex) + "</small></td><td>" + esc(p.village) + "</td><td>" + esc(le ? le.res : "—") + (p.start ? "<br><small>Treatment since " + fmt(p.start) + " (" + days(p.start, T()) + " days)</small>" : "") + "</td><td>" + fmt(p.next) + "</td><td>" + g[1].map(function (a, i) { return '<button class="cn-ghost sm" data-p="fact" data-id="' + p.id + '" data-g="' + esc(g[0]) + '" data-i="' + i + '">' + esc(a[0]) + "</button>"; }).join(" ") + "</td></tr>"; }).join("") + "</table></div>" : '<div class="cn-empty">None.</div>');
    }).join("");
  }
  function vSession(P, L) {
    var sd = DB.sessDay || "Wednesday", nx = nextWeekday(sd), due = L.filter(function (p) { var s = immStatus(p); return s.dose && s.next <= addDays(days(T(), nx) + 0, T()); });
    return '<div class="cn-row"><div><div class="cn-eye dark">Session day planner (ANM)</div><h2 class="cn-h2 m0">Next session: ' + fmt(nx) + " (" + esc(sd) + ')</h2></div><label class="cn-lab" style="max-width:220px">Session day<select data-p="sday">' + ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"].map(function (d) { return "<option" + (d === sd ? " selected" : "") + ">" + d + "</option>"; }).join("") + "</select></label></div>" +
      '<div class="cn-kpis">' + kpi(due.length, "Children due at this session", "warn") + UIP.slice(0, 6).map(function (u) { var n = due.filter(function (p) { return immStatus(p).dose[0] === u[0]; }).length; return n ? kpi(n, u[0] + " doses") : ""; }).join("") + "</div>" +
      '<h2 class="cn-h2">Due list for the session</h2>' + (due.length ? '<div class="cn-tbl"><table><tr><th>Child</th><th>Village</th><th>Age</th><th>Dose due</th><th></th></tr>' + due.map(function (p) { var s = immStatus(p); return "<tr" + (s.status === "Overdue" || /Drop/.test(s.status) ? ' class="cn-urg"' : "") + "><td><b>" + esc(p.name) + "</b></td><td>" + esc(p.village) + "</td><td>" + Math.floor(ageD(p) / 30.4) + " mo</td><td>" + esc(s.dose[0] + " — " + s.dose[2]) + "<br><small>" + esc(s.status) + '</small></td><td><button class="cn-btn sm" data-p="give" data-id="' + p.id + '">✓ Given</button></td></tr>'; }).join("") + "</table></div>" : '<div class="cn-empty">No child due.</div>') +
      '<h2 class="cn-h2">Vaccine and supplies needed (approx.)</h2><div class="cn-mini">Plan doses from the due list plus 10% for walk-ins; open-vial policy as per state guidance. ASHAs mobilise the listed families one day before the session.</div>';
  }
  function nextWeekday(name) { var map = { Sunday: 0, Monday: 1, Tuesday: 2, Wednesday: 3, Thursday: 4, Friday: 5, Saturday: 6 }, d = today(); while (d.getDay() !== map[name]) d.setDate(d.getDate() + 1); return ymd(d); }

  /* --------------------------------- officer --------------------------------- */
  function vOff(P, L) {
    var K = P.kpi(L);
    var byV = VILLAGES.map(function (v) { var a = L.filter(function (p) { return p.village === v; }); var c = {}; P.statuses.forEach(function (s) { c[s] = a.filter(function (p) { return stOf(p) === s; }).length; }); return [v, a.length, c]; });
    var casc = S.k === "immun" ? P.cascade.map(function (d) { return [d, L.filter(function (p) { return (p.given || []).indexOf(d) >= 0; }).length]; }) : P.cascade.map(function (c) { return [c[0], L.filter(c[1]).length]; });
    var mx = Math.max.apply(null, casc.map(function (c) { return c[1]; }).concat([1]));
    var drop = L.filter(function (p) { var st = stOf(p); return /Missed|Lost|Drop|Overdue/.test(st); });
    return '<div class="cn-eye dark">Block / district officer</div><h2 class="cn-h2 m0">' + esc(P.title) + " — coverage</h2>" +
      '<div class="cn-kpis">' + K.map(function (k) { return kpi(k[0], k[1], k[2]); }).join("") + "</div>" +
      '<h2 class="cn-h2">' + (S.k === "immun" ? "Doses received (children registered)" : "Care cascade") + '</h2><div class="pg-casc">' + casc.map(function (c) { return '<div><span>' + esc(c[0]) + '</span><i style="width:' + Math.max(2, Math.round(c[1] / mx * 100)) + '%"></i><b>' + c[1] + "</b></div>"; }).join("") + "</div>" +
      '<h2 class="cn-h2">By village</h2><div class="cn-tbl"><table><tr><th>Village</th><th>Total</th>' + P.statuses.map(function (s) { return "<th>" + esc(s) + "</th>"; }).join("") + "</tr>" + byV.map(function (r) { return "<tr><td><b>" + r[0] + "</b></td><td>" + r[1] + "</td>" + P.statuses.map(function (s) { var n = r[2][s]; return "<td" + (n && /Missed|Lost|Drop|Overdue/.test(s) ? ' style="background:#FEF2F2;font-weight:700"' : "") + ">" + n + "</td>"; }).join("") + "</tr>"; }).join("") + "</table></div>" +
      '<h2 class="cn-h2">Action list — drop-outs and overdue (' + drop.length + ')</h2>' + (drop.length ? '<div class="cn-tbl"><table><tr><th>Name</th><th>Village</th><th>Status</th><th>Due since</th></tr>' + drop.map(function (p) { var nx = S.k === "immun" ? immStatus(p).next : p.next; return "<tr><td>" + esc(p.name) + "</td><td>" + esc(p.village) + "</td><td>" + pill(stOf(p), "red") + "</td><td>" + fmt(nx) + "</td></tr>"; }).join("") + "</table></div>" : '<div class="cn-empty">No drop-outs.</div>') +
      '<div class="cn-acts"><button class="cn-ghost" data-p="csv">⬇️ Monthly report (CSV)</button><button class="cn-ghost" data-p="reseed">Reset data</button></div><div class="cn-mini">Figures here are from the village cluster plus anyone you add. On the live system they come from the national portals (' + P.links.map(function (l) { return esc(l[0]); }).join(", ") + ").</div>";
  }

  /* --------------------------------- events ---------------------------------- */
  function onClick(e) {
    var t = e.target.closest("[data-p]"); if (!t) return;
    var a = t.getAttribute("data-p"), id = t.getAttribute("data-id"), v = t.getAttribute("data-v"), P = PROGS[S.k], L = people(S.k);
    if ((t.tagName === "SELECT" || t.tagName === "INPUT") && t.type !== "button") return;
    if (a === "close") return close();
    if (a === "tab") { S.tab = v; S.sel = null; S.lastRes = null; render(); return top(); }
    if (a === "prog") { S.k = v; S.sel = null; S.res = null; S.ans = {}; S.sg = []; S.lastRes = null; S.cc = null; render(); return top(); }
    if (a === "ans") { S.ans = S.ans || {}; S.ans[t.getAttribute("data-q")] = +v; S.sg = [].slice.call(document.querySelectorAll(".pg-sg:checked")).map(function (c) { return c.value; }); return render(); }
    if (a === "score") { S.sg = [].slice.call(document.querySelectorAll(".pg-sg:checked")).map(function (c) { return c.value; }); var miss = P.check.q.filter(function (q) { return S.ans == null || S.ans[q[0]] == null; }); if (miss.length) return toast("Please answer: " + miss[0][1]); var sc = P.check.q.reduce(function (s, q) { return s + q[2][S.ans[q[0]]][1]; }, 0); S.res = P.check.result(sc, S.sg, S.ans || {}); render(); var r = document.querySelector("#pg-root .cn-alert"); if (r) r.scrollIntoView({ block: "center" }); return; }
    if (a === "cc") { S.cc = { dob: val("cc-d"), upto: val("cc-g") }; if (!S.cc.dob) return toast("Give the date of birth."); return render(); }
    if (a === "goaam") { close(); window.openAAM("token"); return; }
    if (a === "goasha") { close(); window.openASHA("ask"); return; }
    if (a === "addp") { S.adding = true; return render(); }
    if (a === "canp") { S.adding = false; return render(); }
    if (a === "savep") { if (!val("np-n")) return toast("Write the name."); var p = { id: uid("p"), name: val("np-n"), village: val("np-v"), ev: [] }; P.regFields.forEach(function (f) { p[f[0]] = val("np-" + f[0]); }); if (S.k === "npncd") { p.status = "Not screened"; p.next = T(); } if (S.k === "ntep") { p.status = "Presumptive — test due"; p.next = addDays(2); } if (S.k === "immun") { if (!p.dob) return toast("Give the date of birth."); p.given = []; } L.unshift(p); S.adding = false; save(); render(); return toast("Added."); }
    if (a === "open") { S.sel = id; S.lastRes = null; render(); return top(); }
    if (a === "back") { S.sel = null; S.lastRes = null; return render(); }
    if (a === "savev") {
      var pp = L.filter(function (x) { return x.id === S.sel; })[0];
      if (S.k === "immun") { var gv = [].slice.call(document.querySelectorAll(".pg-v:checked:not([disabled])")).map(function (c) { return c.value; }); pp.given = (pp.given || []).concat(gv).filter(function (x, i, aa) { return aa.indexOf(x) === i; }); var ae = val("pv-aefi"); pp.ev.push({ d: T(), by: "ANM", txt: gv.length ? "Given: " + gv.join(", ") : "No dose", res: ae }); save(); render(); return toast(/report now/.test(ae) ? "AEFI recorded — inform the Medical Officer now and refer." : "Saved."); }
      var vals = {}; P.visit.forEach(function (f) { vals[f[0]] = val("pv-" + f[0]); });
      var r = P.assess(pp, vals); pp.status = r.status; pp.next = r.next;
      pp.ev.push({ d: T(), by: "ASHA / ANM", txt: P.visit.filter(function (f) { return vals[f[0]] !== "" && vals[f[0]] != null && !/Not done|Not applicable|Not tested yet/.test(vals[f[0]]); }).map(function (f) { return f[1].split(" (")[0] + ": " + vals[f[0]]; }).join("; "), res: r.flags.join("; ") || r.status });
      S.lastRes = r; save(); render(); var o = document.getElementById("pv-out"); if (o) o.scrollIntoView({ block: "center" }); return;
    }
    if (a === "fact") { var px = L.filter(function (x) { return x.id === id; })[0], g = P.fac.filter(function (x) { return x[0] === t.getAttribute("data-g"); })[0], act = g[1][+t.getAttribute("data-i")]; px.status = act[1]; px.next = act[2] ? addDays(act[2]) : ""; if (act[1] === "On treatment" && !px.start) px.start = T(); px.ev.push({ d: T(), by: "Medical Officer", txt: act[0], res: act[3] || act[1] }); save(); render(); return toast(px.name + ": " + act[1]); }
    if (a === "give") { var c = L.filter(function (x) { return x.id === id; })[0], s = immStatus(c); if (s.dose) { c.given = (c.given || []).concat(s.dose[0]); c.ev.push({ d: T(), by: "ANM (session)", txt: "Given: " + s.dose[0], res: s.dose[2] }); } save(); render(); return toast("Recorded: " + (s.dose ? s.dose[0] : "")); }
    if (a === "csv") { var rows = [["Programme", "Name", "Village", "Age/DOB", "Sex", "Status", "Next due", "Last record"]].concat(L.map(function (p) { var le = (p.ev || [])[p.ev.length - 1]; return [P.title, p.name, p.village, p.dob || p.age, p.sex, stOf(p), S.k === "immun" ? immStatus(p).next : p.next, le ? le.d + " " + le.txt : ""]; })); try { var b = new Blob([rows.map(function (r) { return r.map(function (x) { return '"' + String(x == null ? "" : x).replace(/"/g, '""') + '"'; }).join(","); }).join("\n")], { type: "text/csv" }), l = document.createElement("a"); l.href = URL.createObjectURL(b); l.download = S.k + "-report-" + T() + ".csv"; document.body.appendChild(l); l.click(); l.remove(); } catch (x) { toast("Download not available here."); } return; }
    if (a === "reseed") { DB.reg[S.k] = PROGS[S.k].seed(); save(); render(); return toast("Data reset."); }
  }
  function onChange(e) { var t = e.target, a = t.getAttribute("data-p"); if (a === "progsel") { S.k = t.value; S.sel = null; S.res = null; S.ans = {}; S.sg = []; S.lastRes = null; S.cc = null; S.v = ""; S.q = ""; render(); return top(); } if (a === "vsel") { S.v = t.value; return render(); } if (a === "sday") { DB.sessDay = t.value; save(); return render(); } }
  function onInput(e) { var t = e.target; if (t.getAttribute("data-p") === "q") { S.q = t.value; clearTimeout(onInput.tm); onInput.tm = setTimeout(function () { var p = t.selectionStart; render(); var n = document.querySelector('#pg-root [data-p="q"]'); if (n) { n.focus(); try { n.setSelectionRange(p, p); } catch (x) {} } }, 300); } }

  function open(k, tab) { DB = load(); S.k = PROGS[k] ? k : "npncd"; S.tab = tab || "me"; S.sel = null; S.res = null; S.ans = {}; S.sg = []; S.lastRes = null; S.adding = false; var r = root(); [].forEach.call(r.querySelectorAll(".cn-toast"), function (x) { x.remove(); }); r.classList.add("on"); document.documentElement.style.overflow = "hidden"; render(); top(); }
  function close() { var r = document.getElementById("pg-root"); if (r) r.classList.remove("on"); document.documentElement.style.overflow = ""; }
  window.openProgramme = open;
  document.addEventListener("keydown", function (e) { var r = document.getElementById("pg-root"); if (e.key === "Escape" && r && r.classList.contains("on")) close(); });

  var css = document.createElement("style");
  css.textContent = [
    "#pg-root{position:fixed;inset:0;z-index:99998;display:none;background:rgba(15,23,42,.5);backdrop-filter:blur(3px)}#pg-root.on{display:flex;justify-content:center}",
    "#pg-root h2{font-family:'Source Sans 3',system-ui,sans-serif!important;font-weight:700!important;letter-spacing:0!important}#pg-root .cn-hero h2{color:#fff!important;margin:4px 0 6px;font-size:24px}#pg-root .cn-h2{color:#14213D!important;font-size:18px;margin:20px 0 10px}#pg-root .cn-h2.m0{margin:2px 0}",
    "#pg-root input,#pg-root select,#pg-root textarea{border:1px solid #D7E0EC;border-radius:10px;padding:8px 10px;font:14px inherit;font-family:inherit;background:#fff;color:#14213D;max-width:100%}",
    "#pg-root .cn-btn{display:inline-block;background:#fff!important;color:#111827!important;border:1.5px solid #1F2937!important;box-shadow:0 2px 0 #1F2937!important;border-radius:12px;padding:11px 18px;font:700 14.5px inherit;font-family:inherit;cursor:pointer;text-decoration:none}#pg-root .cn-btn.sm{padding:8px 13px;font-size:13.5px}",
    "#pg-root .cn-ghost{display:inline-block;background:#fff!important;color:#1F2937!important;border:1px solid #D1D5DB!important;border-radius:10px;padding:8px 12px;font:600 13.5px inherit;font-family:inherit;cursor:pointer;text-decoration:none}#pg-root .cn-ghost.sm{padding:5px 9px;font-size:12.5px}",
    "#pg-root .cn-tabs button.on{color:#111827!important;border-bottom:3px solid #1F2937!important;font-weight:700!important}#pg-root .cn-chip.on{background:#F3F4F6!important;border:2px solid #1F2937!important;color:#111827!important}",
    ".pg-sw{margin-left:auto;display:flex;gap:4px;align-items:center;padding-bottom:4px;font-size:13px;color:#4A5A75}.pg-sw select{margin-left:6px;font-weight:700}#pg-root .pg-sw button{border:1px solid #D1D5DB!important;border-bottom:1px solid #D1D5DB!important;border-radius:999px;padding:5px 12px;font-size:13px}#pg-root .pg-sw button.on{background:#F3F4F6!important;border:2px solid #1F2937!important;font-weight:700}",
    ".pg-facts{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:8px;margin-bottom:10px}.pg-facts div{background:#fff;border:1px solid #E3E9F2;border-radius:12px;padding:12px}.pg-facts b{display:block;margin-bottom:3px}.pg-facts span{font-size:13px;color:#4A5A75}",
    ".pg-casc{background:#fff;border:1px solid #E3E9F2;border-radius:12px;padding:12px 14px}.pg-casc div{display:grid;grid-template-columns:200px 1fr 50px;gap:10px;align-items:center;margin:5px 0;font-size:13.5px}.pg-casc i{display:block;height:16px;border-radius:5px;background:#0E7490}.pg-casc b{text-align:right}",
    "@media(max-width:700px){.pg-casc div{grid-template-columns:120px 1fr 40px}.pg-sw{margin-left:0}}"
  ].join("");
  document.head.appendChild(css);

  var HOOK = [[/^Non-Communicable Diseases/i, "npncd", "🩺  Open NCD programme: risk check, screening register & coverage  →"], [/^TB Elimination/i, "ntep", "🫁  Open TB programme: symptom check, register, treatment & coverage  →"], [/^Immunization records/i, "immun", "💉  Open Immunization: child schedule, session due list & coverage  →"]];
  HOOK = HOOK.concat(((window.BH_PROGS_MORE || {}).__hooks) || []);
  function inject() { var hs = document.querySelectorAll("h1,h2,h3"); for (var i = 0; i < hs.length; i++) { var tx = hs[i].textContent.trim(), h = null; HOOK.forEach(function (x) { if (x[0].test(tx)) h = x; }); if (h && !hs[i].closest("#pg-root") && hs[i].parentElement && !hs[i].parentElement.querySelector(".pg-launch")) { var b = document.createElement("button"); b.className = "cn-launch pg-launch"; b.textContent = h[2]; b.setAttribute("data-k", h[1]); b.addEventListener("click", function (ev) { ev.preventDefault(); ev.stopPropagation(); open(this.getAttribute("data-k")); }); (hs[i].nextElementSibling || hs[i]).insertAdjacentElement("afterend", b); } } }
  var sch = false, mo = new MutationObserver(function () { if (sch) return; sch = true; requestAnimationFrame(function () { sch = false; inject(); }); });
  if (document.body) mo.observe(document.body, { childList: true, subtree: true });
  inject();
})();
