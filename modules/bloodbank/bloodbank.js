/* ============================================================================
   Blood Bank sub-module (service key: blood)            window.openBloodBank()
   Replaces the earlier "Blood banks" tabs inside the hospital module.

   Six tabs, one store (localStorage "bh-blood-v1", this browser only):
     1. Find blood     group + component -> live stock at connected centres
                       (compatible groups too), request with tracking, licensed
                       blood centres from the state registry, compatibility chart
     2. Donate         eligibility check, donor card, emergency SOS alerts,
                       donation history and e-certificate
     3. Camps          camp calendar and slot booking; centre plans camps,
                       checklist, records units collected after the camp
     4. Hospital desk  requisition with sample, tracking, issued bag numbers,
                       transfusion record and reaction report (haemovigilance)
     5. Centre desk    overview & cold chain, request inbox (hospitals, families,
                       Command Centre) with cross-match / reserve / issue (FEFO),
                       bag-level inventory with expiry, donor screening and
                       collection, TTI testing and component separation,
                       inter-centre transfers, donor registry with SOS
     6. Insights       network stock and days of cover, collections vs issues,
                       wastage by reason, quality indicators, expiring units
   Public API for other modules: window.BloodBank (centres, request, requests).
   Stock and people are demonstration data. Real stock: e-RaktKosh.
   ========================================================================== */
(function () {
  "use strict";
  if (window.__bhBlood) return; window.__bhBlood = 1;

  /* ------------------------------- store ---------------------------------- */
  var KEY = "bh-blood-v1", DB;
  function load() { try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { return null; } }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(DB)); } catch (e) {} }

  /* ------------------------------ helpers --------------------------------- */
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function uid(p) { return (p || "x") + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function ymd(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function today() { var d = new Date(); d.setHours(0, 0, 0, 0); return d; }
  function T() { return ymd(today()); }
  function addDays(n, from) { var d = from ? new Date(from + "T00:00:00") : today(); d.setDate(d.getDate() + n); return ymd(d); }
  function dleft(s) { return Math.round((new Date(s + "T00:00:00") - today()) / 86400000); }
  function fmt(s) { if (!s) return "—"; return new Date(s + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }); }
  function fmtS(s) { if (!s) return "—"; return new Date(s + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" }); }
  function hm(t) { var d = new Date(t); return pad(d.getHours()) + ":" + pad(d.getMinutes()); }
  function when(t) { var d = new Date(t); return (ymd(d) === T() ? "Today" : fmtS(ymd(d))) + " " + hm(t); }
  function ri(a, b) { return a + Math.floor(Math.random() * (b - a + 1)); }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function val(id) { var e = document.getElementById(id); return e ? (e.type === "checkbox" ? e.checked : String(e.value).trim()) : ""; }
  function num(id) { var v = parseFloat(val(id)); return isNaN(v) ? null : v; }
  function sum(a) { return a.reduce(function (s, x) { return s + x; }, 0); }

  /* ------------------------------ reference ------------------------------- */
  var GROUPS = ["A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-"];
  var GW = { "B+": 32, "O+": 31, "A+": 22, "AB+": 8, "B-": 2, "O-": 2, "A-": 2, "AB-": 1 }; // approximate share in India (%)
  /* code, name, shelf life in days, storage */
  var COMP = [["wb", "Whole blood", 35, "2–6 °C"], ["prbc", "Packed red cells", 42, "2–6 °C"], ["plt", "Platelets", 5, "20–24 °C on an agitator"], ["ffp", "Fresh frozen plasma", 365, "−30 °C or colder"], ["cryo", "Cryoprecipitate", 365, "−30 °C or colder"]];
  var BAGS = { single: ["wb"], double: ["prbc", "ffp"], triple: ["prbc", "ffp", "plt"], quadruple: ["prbc", "ffp", "plt", "cryo"] };
  var TTI = [["hiv", "HIV 1 & 2"], ["hbv", "Hepatitis B (HBsAg)"], ["hcv", "Hepatitis C"], ["syp", "Syphilis"], ["mal", "Malaria"]];
  var RS = ["Requested", "Sample received", "Cross-matched & reserved", "Issued"];
  var URG = ["Emergency (within 1 hour)", "Today", "Planned (surgery / transfusion day)"];
  var WASTE = ["Expired", "TTI reactive", "Bag leak / broken", "Haemolysed / clots", "Cold chain failure", "Other"];
  var REACT = ["None", "Fever / chills", "Rash / itching", "Breathlessness", "Low BP / shock", "Dark urine / back pain", "Other"];
  var HOSPS = ["Sub-District Hospital, Baramati", "Women's Hospital, Baramati", "District Hospital, Pune", "Rural Hospital, Indapur", "Rural Hospital, Supe"];
  var DISTRICTS = ["Pune", "Satara", "Solapur", "Ahilyanagar"];
  function cname(c) { var x = COMP.filter(function (k) { return k[0] === c; })[0]; return x ? x[1] : c; }
  function life(c) { return COMP.filter(function (k) { return k[0] === c; })[0][2]; }
  function abo(g) { return g.replace(/[+-]/, ""); }
  function rh(g) { return g.slice(-1); }
  var RBC = { "O-": ["O-"], "O+": ["O+", "O-"], "A-": ["A-", "O-"], "A+": ["A+", "A-", "O+", "O-"], "B-": ["B-", "O-"], "B+": ["B+", "B-", "O+", "O-"], "AB-": ["AB-", "A-", "B-", "O-"], "AB+": GROUPS.slice() };
  var PLA = { O: ["O", "A", "B", "AB"], A: ["A", "AB"], B: ["B", "AB"], AB: ["AB"] };
  /* can a patient of group r receive component c from a donor of group d? */
  function ok(r, d, c) {
    if (!r || !d) return false;
    if (c === "prbc") return RBC[r].indexOf(d) >= 0;
    if (c === "wb") return abo(r) === abo(d) && (rh(r) === "+" || rh(d) === "-");
    if (c === "plt") return PLA[abo(r)].indexOf(abo(d)) >= 0 && (rh(r) === "+" || rh(d) === "-");
    return PLA[abo(r)].indexOf(abo(d)) >= 0; // ffp, cryo
  }
  function okGroups(r, c) { return GROUPS.filter(function (d) { return ok(r, d, c); }); }
  function gap(sex) { return sex === "F" ? 120 : 90; }

  /* ------------------------------- seed ----------------------------------- */
  var FN = ["Sunita", "Ganesh", "Pooja", "Rahul", "Kavita", "Sachin", "Ashwini", "Vikas", "Snehal", "Amol", "Priya", "Nitin", "Manisha", "Sandeep", "Rupali", "Mahesh", "Swati", "Ajay", "Deepali", "Tushar", "Shital", "Yogesh", "Komal", "Prashant"];
  var LN = ["Pawar", "Jadhav", "Shinde", "More", "Kale", "Deshmukh", "Gaikwad", "Bhosale", "Patil", "Kulkarni", "Salunkhe", "Thorat", "Jagtap", "Kamble", "Mane", "Sawant"];
  function wg() { var r = Math.random() * 100, s = 0; for (var g in GW) { s += GW[g]; if (r < s) return g; } return "O+"; }
  function mob() { return "98" + ri(10, 99) + " " + ri(100, 999) + " " + ri(100, 999); }
  function bagNo(c) { var C = DB.centres[c]; C.seq = (C.seq || 0) + 1; var d = today(); return C.code + "-" + String(d.getFullYear()).slice(2) + pad(d.getMonth() + 1) + "-" + String(C.seq).padStart(4, "0"); }
  function seed() {
    DB = { v: 1, centres: {}, units: [], donors: [], cols: [], reqs: [], xfer: [], camps: [], sos: [], temps: [], hv: [], waste: [], log: [], hist: {}, me: null, hosp: null, myDonor: null, myReqs: [] };
    var mk = function (id, name, code, d, type, lic, ph, bsu) { DB.centres[id] = { id: id, name: name, code: code, d: d, type: type, lic: lic, ph: ph, bsu: bsu || null, seq: 0, demo: 1 }; };
    mk("c1", "Blood Centre, Sub-District Hospital Baramati", "BRM", "Pune", "Government", "BC-0412 (sample)", "02112 220000");
    mk("c2", "Blood Centre, District Hospital Pune", "PNE", "Pune", "Government", "BC-0107 (sample)", "020 2600 0000");
    mk("c3", "Charitable Blood Centre, Indapur", "IND", "Pune", "Charitable trust", "BC-0655 (sample)", "02111 223000");
    mk("c4", "Blood Storage Unit, Rural Hospital Supe", "SUP", "Pune", "Blood storage unit", "Storage unit of SDH Baramati", "02112 250000", "c1");
    /* donors */
    for (var i = 0; i < 46; i++) { var sex = Math.random() < 0.72 ? "M" : "F", g = i < 6 ? ["O-", "A-", "B-", "AB-", "O-", "B-"][i] : wg(), last = Math.random() < 0.3 ? null : addDays(-ri(20, 400)); DB.donors.push({ id: "d" + i, name: FN[ri(0, FN.length - 1)] + " " + LN[ri(0, LN.length - 1)], g: g, sex: sex, age: ri(19, 58), mobile: mob(), district: pick(["Pune", "Pune", "Pune", "Satara", "Solapur"]), town: pick(["Baramati", "Indapur", "Daund", "Supe", "Pune city", "Jejuri", "Phaltan"]), last: last, n: last ? ri(1, 22) : 0, call: Math.random() < 0.85, c: pick(["c1", "c1", "c2", "c3"]) }); }
    /* units, bag by bag */
    [["c1", 70], ["c2", 110], ["c3", 34]].forEach(function (x) {
      for (var k = 0; k < x[1]; k++) {
        var g = wg(), age = ri(0, 34), coll = addDays(-age), r = Math.random(), bag = r < 0.18 ? "single" : r < 0.88 ? "triple" : "quadruple";
        var bn = bagNo(x[0]), dn = pick(DB.donors);
        BAGS[bag].forEach(function (c) {
          var exp = addDays(life(c), coll); if (c === "plt" && age > 4) return; if (c === "wb" && age > 33) return;
          if (Math.random() < 0.35 && c !== "plt") return; // some already issued
          DB.units.push({ id: bn + (c === "wb" ? "" : "-" + c.toUpperCase()), bag: bn, c: x[0], g: g, comp: c, coll: coll, exp: exp, st: "Available", dn: dn.id });
        });
      }
    });
    /* a few units that expire very soon, to show the alerts */
    ["O+", "B+", "A+"].forEach(function (g, i) { var bn = bagNo("c1"); DB.units.push({ id: bn, bag: bn, c: "c1", g: g, comp: "wb", coll: addDays(-(34 - i)), exp: addDays(1 + i), st: "Available", dn: "d7" }); });
    /* storage unit stock received from c1 */
    ["O+", "O+", "B+", "B+", "A+", "O-"].forEach(function (g) { var bn = "BRM-XFR-" + ri(1000, 9999); DB.units.push({ id: bn + "-PRBC", bag: bn, c: "c4", g: g, comp: "prbc", coll: addDays(-10), exp: addDays(32), st: "Available", dn: "d3" }); });
    /* collections waiting for tests */
    [0, 1, 2].forEach(function (i) { var d = DB.donors[10 + i], bn = bagNo("c1"); DB.cols.push({ id: uid("cl"), bag: bn, c: "c1", did: d.id, dname: d.name, g: d.g, bt: i === 2 ? "single" : "triple", vol: 450, d: T(), t: Date.now() - (3 - i) * 3600000, st: "Awaiting tests", src: "Walk-in", vt: "Voluntary" }); });
    /* requests */
    var now = Date.now();
    var rq = function (o) { o.id = uid("rq"); o.code = "BR" + ri(10000, 99999); o.st = o.st || "Requested"; o.uids = []; DB.reqs.push(o); return o; };
    rq({ src: "hospital", c: "c1", from: "Sub-District Hospital, Baramati", hosp: "Sub-District Hospital, Baramati", patient: "Sunita Pawar", age: 27, sex: "F", g: "O+", comp: "prbc", units: 2, urg: URG[0], ind: "Postpartum haemorrhage, Hb 6.1", doc: "Dr. A. Rao (OBG)", t0: now - 25 * 60000 });
    rq({ src: "family", c: "c1", from: "Family · Women's Hospital, Baramati", hosp: "Women's Hospital, Baramati", patient: "Ramesh Jadhav", age: 41, sex: "M", g: "B+", comp: "plt", units: 4, urg: URG[1], ind: "Dengue, platelets 18,000", mobile: "98220 145 778", t0: now - 2.5 * 3600000, st: "Sample received" });
    rq({ src: "hospital", c: "c1", from: "District Hospital, Pune", hosp: "District Hospital, Pune", patient: "Aarav More", age: 9, sex: "M", g: "B-", comp: "prbc", units: 1, urg: URG[2], ind: "Thalassaemia major — regular transfusion", doc: "Dr. P. Kulkarni (Paeds)", t0: now - 5 * 3600000 });
    rq({ src: "hospital", c: "c2", from: "District Hospital, Pune", hosp: "District Hospital, Pune", patient: "Lata Salunkhe", age: 63, sex: "F", g: "A+", comp: "ffp", units: 3, urg: URG[1], ind: "Liver disease, raised INR", doc: "Dr. S. Mane (Medicine)", t0: now - 3 * 3600000 });
    rq({ src: "hospital", c: "c4", from: "Rural Hospital, Supe", hosp: "Rural Hospital, Supe", patient: "Kavita Thorat", age: 24, sex: "F", g: "O+", comp: "prbc", units: 1, urg: URG[1], ind: "Severe anaemia in pregnancy", doc: "Dr. N. Shinde", t0: now - 1.5 * 3600000 });
    /* transfers */
    DB.xfer.push({ id: uid("tx"), from: "c1", to: "c4", g: "O+", comp: "prbc", units: 4, st: "Requested", t: now - 4 * 3600000, uids: [], note: "Weekly top-up for the storage unit" });
    DB.xfer.push({ id: uid("tx"), from: "c2", to: "c1", g: "B-", comp: "prbc", units: 1, st: "Requested", t: now - 50 * 60000, uids: [], note: "For thalassaemia patient (BR request)" });
    /* camps */
    DB.camps = [
      { id: "cp1", c: "c1", date: addDays(5), place: "Gram Panchayat hall, Supe", org: "Supe Gram Panchayat & youth mandal", target: 60, booked: [], check: { perm: 1, mo: 1 }, done: null },
      { id: "cp2", c: "c1", date: addDays(12), place: "Arts & Science College, Baramati", org: "NSS unit of the college", target: 120, booked: [], check: { perm: 1 }, done: null },
      { id: "cp3", c: "c2", date: addDays(19), place: "Sugar factory, Malegaon", org: "Factory workers' union", target: 90, booked: [], check: {}, done: null },
      { id: "cp4", c: "c3", date: addDays(9), place: "Ganesh mandal hall, Indapur", org: "Indapur Ganesh mandal", target: 50, booked: [], check: { perm: 1 }, done: null },
      { id: "cp0", c: "c1", date: addDays(-16), place: "Police headquarters, Baramati", org: "Baramati police", target: 70, booked: [], check: { perm: 1, mo: 1, staff: 1, food: 1, cold: 1 }, done: { coll: 64, def: 11 } },
      { id: "cpa", c: "c2", date: addDays(-27), place: "IT park, Hinjewadi", org: "Company CSR team", target: 100, booked: [], check: { perm: 1, mo: 1, staff: 1, food: 1, cold: 1 }, done: { coll: 87, def: 19 } }
    ];
    /* history for insights: 8 weeks (oldest first) */
    var H = function (base, iss, waste) { return { coll: [0, 1, 2, 3, 4, 5, 6, 7].map(function () { return Math.round(base * (0.75 + Math.random() * 0.5)); }), iss: [0, 1, 2, 3, 4, 5, 6, 7].map(function () { return Math.round(iss * (0.8 + Math.random() * 0.4)); }), tti: [base * 8, Math.max(1, Math.round(base * 8 * 0.018))], vol: [Math.round(base * 8 * 0.78), Math.round(base * 8 * 0.22)], waste: waste }; };
    DB.hist = { c1: H(46, 44, { "Expired": 21, "TTI reactive": 7, "Bag leak / broken": 3, "Haemolysed / clots": 2, "Cold chain failure": 0, "Other": 1 }), c2: H(78, 81, { "Expired": 38, "TTI reactive": 11, "Bag leak / broken": 4, "Haemolysed / clots": 5, "Cold chain failure": 2, "Other": 2 }), c3: H(22, 19, { "Expired": 9, "TTI reactive": 3, "Bag leak / broken": 1, "Haemolysed / clots": 0, "Cold chain failure": 0, "Other": 0 }), c4: { coll: [0, 0, 0, 0, 0, 0, 0, 0], iss: [3, 5, 4, 6, 3, 5, 4, 6], tti: [0, 0], vol: [0, 0], waste: { "Expired": 2, "TTI reactive": 0, "Bag leak / broken": 0, "Haemolysed / clots": 0, "Cold chain failure": 0, "Other": 0 } } };
    for (var h = 6; h >= 0; h--) DB.temps.push({ c: "c1", t: Date.now() - h * 12 * 3600000, fr: +(3 + Math.random() * 2).toFixed(1), pl: +(21 + Math.random() * 2).toFixed(1), dz: -(32 + Math.round(Math.random() * 6)) });
    save();
  }
  function init() { DB = load(); if (!DB || DB.v !== 1) seed(); sweep(); }

  /* units past expiry become wastage */
  function sweep() {
    var t = T(), ch = false;
    DB.units.forEach(function (u) { if ((u.st === "Available" || u.st === "Reserved") && u.exp < t) { u.st = "Expired"; DB.waste.push({ c: u.c, g: u.g, comp: u.comp, reason: "Expired", d: t, id: u.id }); ch = true; } });
    if (ch) save();
  }

  /* ------------------------------ queries --------------------------------- */
  function units(c, f) { return DB.units.filter(function (u) { return u.c === c && (!f || f(u)); }); }
  function avail(c, g, comp) { return units(c, function (u) { return u.st === "Available" && u.g === g && u.comp === comp; }).length; }
  function availOk(c, g, comp) { return units(c, function (u) { return u.st === "Available" && u.comp === comp && ok(g, u.g, comp); }).length; }
  function alloc(c, g, comp, n) {
    return units(c, function (u) { return u.st === "Available" && u.comp === comp && ok(g, u.g, comp) && u.exp >= T(); })
      .sort(function (a, b) { return (a.g === g ? 0 : 1) - (b.g === g ? 0 : 1) || (a.exp < b.exp ? -1 : a.exp > b.exp ? 1 : 0); }).slice(0, n);
  }
  function centreList() { return Object.keys(DB.centres).map(function (k) { return DB.centres[k]; }); }
  function donorOk(d) { return !(d.defer && d.defer > T()) && (!d.last || addDays(gap(d.sex), d.last) <= T()); }
  function myDonor() { return DB.donors.filter(function (d) { return d.id === DB.myDonor; })[0] || null; }
  function logEv(c, type, n) { DB.log.push({ c: c, type: type, n: n, d: T() }); }
  function weekLive(c, type) { var from = addDays(-6); return sum(DB.log.filter(function (l) { return (!c || l.c === c) && l.type === type && l.d >= from; }).map(function (l) { return l.n; })); }

  /* Command Centre requests from the main portal (citizens flagged high-risk) */
  function ccList() { try { return (typeof bloodReq !== "undefined" ? bloodReq : []); } catch (e) { return []; } }
  function ccName(r) { try { var c = C(r.cid); return c ? c.name : "Citizen"; } catch (e) { return "Citizen"; } }

  /* ------------------------------ UI shell -------------------------------- */
  var ST = { tab: "find", sub: "ov", g: "O+", comp: "prbc", inv: { g: "", comp: "", st: "Available" }, dq: "", dg: "", dok: false, scope: "all", ostate: "Maharashtra", odist: "Pune" };
  var TABS = [["find", "🩸 Find blood"], ["donate", "❤️ Donate"], ["camps", "⛺ Camps"], ["hosp", "🏥 Hospital desk"], ["desk", "🏦 Centre desk"], ["insights", "📊 Insights"]];
  var SUBS = [["ov", "Overview"], ["req", "Requests"], ["inv", "Inventory"], ["col", "Donor screening & collection"], ["test", "Testing & components"], ["xfer", "Transfers"], ["donors", "Donors & SOS"]];
  function root() {
    var r = document.getElementById("bk-root");
    if (!r) {
      r = document.createElement("div"); r.id = "bk-root";
      r.innerHTML = '<div class="cn-shell" role="dialog" aria-label="Blood Bank"><header class="cn-top bk-top"><button class="cn-x0" data-b="close" aria-label="Back">←</button><div class="cn-top-t"><b>Blood Bank</b><span>Find blood, donate, and run a blood centre — stock, requests, testing and transfers</span></div><button class="cn-x0" data-b="close" aria-label="Close">✕</button></header><nav class="cn-tabs"></nav><div class="cn-body"></div></div>';
      document.body.appendChild(r); r.addEventListener("click", onClick); r.addEventListener("change", onChange); r.addEventListener("input", onInput);
    }
    return r;
  }
  function render() {
    var r = root(); sweep();
    r.querySelector(".cn-tabs").innerHTML = TABS.map(function (t) { return '<button class="' + (ST.tab === t[0] ? "on" : "") + '" data-b="tab" data-v="' + t[0] + '">' + t[1] + "</button>"; }).join("");
    var h = ST.tab === "find" ? vFind() : ST.tab === "donate" ? vDonate() : ST.tab === "camps" ? vCamps() : ST.tab === "hosp" ? vHosp() : ST.tab === "desk" ? vDesk() : vInsights();
    var body = r.querySelector(".cn-body"), strip = body.querySelector(":scope > .lg-strip"), inn = body.querySelector(":scope > .cn-in");
    if (!inn) { inn = document.createElement("div"); inn.className = "cn-in"; body.appendChild(inn); }
    inn.innerHTML = h;
    if (strip && strip.nextSibling !== inn) body.insertBefore(strip, inn);
    if (ST.tab === "hosp") setTimeout(hrStock, 0);
  }
  function top() { var b = document.querySelector("#bk-root .cn-body"); if (b) b.scrollTop = 0; }
  function toast(t) { [].forEach.call(document.querySelectorAll("#bk-root .cn-toast"), function (x) { x.remove(); }); var d = document.createElement("div"); d.className = "cn-toast"; d.textContent = t; root().appendChild(d); setTimeout(function () { d.remove(); }, 3000); }
  function card(h, c) { return '<div class="cn-card ' + (c || "") + '">' + h + "</div>"; }
  function kpi(n, t, c) { return '<div class="cn-kpi ' + (c || "") + '"><b>' + n + "</b><span>" + t + "</span></div>"; }
  function pill(t, c) { return '<span class="cn-pill ' + (c || "") + '">' + esc(t) + "</span>"; }
  function hero(eye, h, p) { return '<section class="cn-hero bk-hero"><div><div class="cn-eye">' + eye + "</div><h2>" + h + "</h2><p>" + p + "</p></div></section>"; }
  function opts(list, cur) { return list.map(function (x) { var v = Array.isArray(x) ? x[0] : x, l = Array.isArray(x) ? x[1] : x; return '<option value="' + esc(v) + '"' + (String(cur) === String(v) ? " selected" : "") + ">" + esc(l) + "</option>"; }).join(""); }
  function stPill(s) { return pill(s, s === "Issued" || s === "Received" ? "green" : s === "Rejected" || s === "Declined" ? "red" : s === "Requested" ? "amber" : "blue"); }
  function steps(cur) { var k = RS.indexOf(cur); return '<ol class="bk-steps">' + RS.map(function (s, i) { return '<li class="' + (i < k ? "done" : i === k ? "now" : "") + '"><i>' + (i < k ? "✓" : i + 1) + "</i><span>" + s + "</span></li>"; }).join("") + "</ol>"; }
  function stockPill(n) { return n >= 5 ? pill(n + " units", "green") : n > 0 ? pill("Only " + n + " left", "amber") : pill("Not available", "red"); }
  function printHTML(h) { var p = document.getElementById("bk-print") || document.body.appendChild(Object.assign(document.createElement("div"), { id: "bk-print" })); p.innerHTML = h; document.documentElement.classList.add("bk-printing"); setTimeout(function () { try { window.print(); } catch (e) {} document.documentElement.classList.remove("bk-printing"); }, 60); }
  function bars(list, unit, cls) { var mx = Math.max.apply(null, list.map(function (x) { return x[1]; }).concat([1])); return '<div class="bk-hbars ' + (cls || "") + '">' + list.map(function (x) { return '<div class="bk-hb" title="' + esc(x[0] + ": " + x[1] + " " + unit) + '"><span>' + esc(x[0]) + '</span><div><i style="width:' + Math.max(2, Math.round(x[1] / mx * 100)) + '%"></i></div><b>' + x[1] + "</b></div>"; }).join("") + "</div>"; }

  /* =============================== FIND BLOOD ============================= */
  function vFind() {
    var g = ST.g, c = ST.comp, okg = okGroups(g, c);
    var rows = centreList().map(function (C) { return [C, avail(C.id, g, c), availOk(C.id, g, c)]; }).sort(function (a, b) { return b[2] - a[2]; });
    var mine = DB.reqs.filter(function (r) { return DB.myReqs.indexOf(r.id) >= 0; }).slice().reverse();
    return hero("Blood Bank", "Find blood near you, right now", "Choose the blood group and component the doctor wrote on the requisition. You will see live stock at blood centres connected to this portal, including other groups that are safe for the patient. Blood is issued only against a doctor's requisition, after cross-matching with the patient's sample.") +
      '<div class="cn-alert amber"><b>Live stock for every licensed blood centre in India:</b> <a href="https://eraktkosh.mohfw.gov.in/" target="_blank" rel="noopener">e-RaktKosh ↗</a>. Pregnant women and sick newborns get free blood at government hospitals (JSSK). Never pay a middleman for blood.</div>' +
      '<div class="cn-sub">Patient\'s blood group</div><div class="cn-chips wrap">' + GROUPS.map(function (x) { return '<button class="cn-chip' + (g === x ? " on" : "") + '" data-b="fg" data-v="' + x + '">' + x + "</button>"; }).join("") + "</div>" +
      '<div class="cn-sub">Component</div><div class="cn-chips wrap">' + COMP.map(function (x) { return '<button class="cn-chip' + (c === x[0] ? " on" : "") + '" data-b="fc" data-v="' + x[0] + '">' + x[1] + "</button>"; }).join("") + "</div>" +
      '<div class="cn-mini">Safe for a ' + esc(g) + " patient (" + esc(cname(c).toLowerCase()) + "): <b>" + okg.join(", ") + "</b>. The blood centre always confirms by cross-match.</div>" +
      '<div class="cn-plist bk-list">' + rows.map(function (r) {
        var C = r[0];
        return '<div class="cn-fac"><div class="cn-fac-ic bk-ic">🩸</div><div class="cn-fac-b"><b>' + esc(C.name) + '</b><div class="cn-mini">' + esc(C.type + " · " + C.d) + " · 📞 " + esc(C.ph) + " · stock updated " + hm(Date.now() - ri(5, 40) * 60000) + '</div><div class="cn-acts">' + pill(g + ": " + r[1], r[1] ? "green" : "") + " " + stockPill(r[2]) + ' <span class="cn-mini">compatible incl. ' + esc(okg.filter(function (x) { return x !== g; }).slice(0, 3).join(", ") || "none") + "</span>" + (r[2] > 0 ? '<button class="cn-ghost sm" data-b="creq" data-id="' + C.id + '">Request</button>' : "") + "</div></div></div>";
      }).join("") + "</div>" +
      (ST.creq ? reqForm() : "") +
      (mine.length ? '<h2 class="cn-h2">My requests</h2>' + mine.map(function (r) {
        return card('<div class="cn-row"><div><b>' + esc(r.units + " × " + r.g + " " + cname(r.comp)) + "</b> for " + esc(r.patient) + '<div class="cn-mini">Tracking code <b>' + esc(r.code) + "</b> · " + esc(DB.centres[r.c].name) + " · sent " + when(r.t0) + "</div></div>" + stPill(r.st) + "</div>" + (r.st === "Rejected" ? '<div class="cn-alert red">Not accepted: ' + esc(r.reason || "") + "</div>" : steps(r.st)) +
          (r.st === "Cross-matched & reserved" ? '<div class="cn-mini">Units are reserved for you. Go to the blood centre with the requisition slip to collect them in a cold box.</div>' : "") + (r.st === "Issued" ? '<div class="cn-mini">Issued bags: ' + esc(r.uids.join(", ")) + ". Take them to the ward at once; transfusion should start within 30 minutes.</div>" : ""));
      }).join("") : "") +
      '<h2 class="cn-h2">Licensed blood centres (registry)</h2>' + registry() +
      '<h2 class="cn-h2">Who can receive from whom</h2><div class="cn-tbl"><table><tr><th>Patient</th><th>Red cells from</th><th>Plasma (FFP) from</th></tr>' + GROUPS.map(function (x) { return "<tr><td><b>" + x + "</b></td><td>" + okGroups(x, "prbc").join(", ") + "</td><td>" + okGroups(x, "ffp").map(abo).filter(function (v, i, a) { return a.indexOf(v) === i; }).join(", ") + " (any Rh)</td></tr>"; }).join("") + '</table></div><div class="cn-mini">O− red cells can go to anyone in an emergency; AB plasma can go to anyone. Whole blood must be the same ABO group. Platelets work best ABO-identical.</div>';
  }
  function reqForm() {
    var C = DB.centres[ST.creq];
    return card('<b>Request ' + esc(ST.g + " " + cname(ST.comp)) + " from " + esc(C.name) + '</b><div class="cn-row2"><label>Patient name<input id="cq-p"></label><label>Age<input id="cq-a" type="number" min="0"></label><label>Hospital where admitted<select id="cq-h">' + opts(HOSPS) + '<option>Other</option></select></label><label>Units<input id="cq-u" type="number" value="1" min="1" max="10"></label><label>Needed<select id="cq-x">' + opts(URG) + '</select></label><label>Your mobile<input id="cq-m" type="tel"></label></div><label class="cn-lab">Reason (from the doctor)<input id="cq-i" placeholder="e.g. surgery, anaemia, dengue"></label><label class="cn-chk"><input type="checkbox" id="cq-r"> I have the doctor\'s requisition form and the patient\'s blood sample</label><div class="cn-acts"><button class="cn-btn sm" data-b="creqsend">Send request</button><button class="cn-ghost sm" data-b="creqx">Cancel</button></div><div class="cn-mini">The blood centre may ask you to arrange a replacement donor, but blood can never be refused for want of one in an emergency.</div>', "bk-form");
  }
  function registry() {
    var O = window.OSM_DIR || {}, states = Object.keys(O).sort();
    if (!states.length) return '<div class="cn-mini">The registry is not loaded on this device. Use e-RaktKosh to find licensed blood centres.</div>';
    var st = O[ST.ostate] ? ST.ostate : states[0], J = O[st], di = J.districts.indexOf(ST.odist);
    var list = J.fac.filter(function (f) { return f[1] === 14 && (di < 0 || f[2] === di); });
    var own = ["Government", "Private", "PPP", "Trust / other"];
    return '<div class="cn-row2"><label>State<select data-b="ost">' + opts(states, st) + '</select></label><label>District<select data-b="odi"><option value="">All districts</option>' + opts(J.districts, di >= 0 ? J.districts[di] : "") + "</select></label></div>" +
      '<div class="cn-mini">' + list.length + " blood centre(s) · source: " + esc(J.src || "OpenStreetMap") + ". Stock is not live here — call before you go.</div>" +
      (list.length ? '<div class="bk-reg">' + list.slice(0, 40).map(function (f) { return '<div class="bk-rg"><b>' + esc(f[0]) + "</b><small>" + esc([f[3], J.districts[f[2]]].filter(Boolean).join(", ")) + (own[f[8]] ? " · " + own[f[8]] : "") + "</small>" + (f[10] ? '<a href="tel:' + esc(String(f[10]).split("/")[0].replace(/[^\d+]/g, "")) + '">📞 ' + esc(f[10]) + "</a>" : "") + (f[6] ? '<a target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=' + f[6] + "," + f[7] + '">Directions →</a>' : "") + "</div>"; }).join("") + "</div>" + (list.length > 40 ? '<div class="cn-mini">Showing 40 of ' + list.length + ". Choose a district to narrow down.</div>" : "") : '<div class="cn-empty">No blood centre in this district in the registry.</div>');
  }

  /* ================================ DONATE ================================ */
  function eligibility(f) {
    var out = [], okk = true, next = null;
    if (f.age && (f.age < 18 || f.age > 65)) { okk = false; out.push("Age must be 18–65 years."); } else if (f.age && f.age > 60 && f.first) { okk = false; out.push("First-time donors should not be older than 60."); }
    if (f.wt && f.wt < 45) { okk = false; out.push("Weight must be at least 45 kg (55 kg for a 450 ml bag)."); }
    if (f.hb && f.hb < 12.5) { okk = false; out.push("Haemoglobin must be at least 12.5 g/dL — eat iron-rich food and check again."); }
    if (f.last) { var nx = addDays(gap(f.sex), f.last); if (nx > T()) { okk = false; next = nx; out.push("You can donate again from " + fmt(nx) + " (" + gap(f.sex) + " days after your last donation)."); } }
    if (f.ill) { okk = false; out.push("Wait until you are fully well (no fever, cold or new medicines)."); }
    if (f.tat) { okk = false; out.push("Wait 12 months after a tattoo, piercing or acupuncture."); }
    if (f.preg) { okk = false; out.push("Not during pregnancy, or while breastfeeding."); }
    return { ok: okk, why: out, next: next };
  }
  function vDonate() {
    var me = myDonor(), f = ST.ef || {}, res = ST.ef ? eligibility(f) : null;
    var alerts = me ? DB.sos.filter(function (s) { return s.donors.some(function (d) { return d.did === me.id && d.st === "Sent"; }); }) : [];
    var hist = me ? DB.cols.filter(function (c) { return c.did === me.id; }).slice().reverse() : [];
    return hero("Donate blood", "One donation can help up to three patients", "Healthy adults aged 18–65 who weigh at least 45 kg can donate. Men can donate every 90 days and women every 120 days. It takes about 30 minutes, and one bag is separated into red cells, plasma and platelets.") +
      alerts.map(function (s) { var r = DB.reqs.filter(function (x) { return x.id === s.rid; })[0]; return card('<div class="bk-sos"><b>🚨 A patient near you needs ' + esc(s.g) + " blood</b><div>" + esc(DB.centres[s.c].name) + (r ? " · for " + esc(cname(r.comp).toLowerCase()) + " · " + esc(r.urg) : "") + ' · sent ' + when(s.t) + '</div><div class="cn-acts"><button class="cn-btn sm" data-b="sosyes" data-id="' + s.id + '">Yes, I can come</button><button class="cn-ghost sm" data-b="sosno" data-id="' + s.id + '">Not today</button><a class="cn-ghost sm" href="tel:' + esc(DB.centres[s.c].ph.replace(/[^\d+]/g, "")) + '">📞 Call the centre</a></div></div>', "bk-alert"); }).join("") +
      (me ? card('<div class="bk-dcard"><div class="bk-dg">' + esc(me.g) + '</div><div style="flex:1"><div class="cn-eye dark">Donor card · ' + esc(me.id.toUpperCase()) + "</div><b>" + esc(me.name) + '</b><div class="cn-mini">' + esc(me.district) + " · " + esc(me.mobile) + " · " + me.n + " donation(s)" + (me.call ? " · will be alerted in emergencies" : "") + '</div><div class="cn-mini">' + (me.last ? "Last donated " + fmt(me.last) + " · " + (donorOk(me) ? "<b>you can donate now</b>" : "next from <b>" + fmt(addDays(gap(me.sex), me.last)) + "</b>") : "No donation recorded yet — you can donate now") + "</div>" + badge(me.n) + '</div></div><div class="cn-acts"><button class="cn-ghost sm" data-b="dcall">' + (me.call ? "🔕 Stop emergency alerts" : "🔔 Alert me in emergencies") + '</button><button class="cn-ghost sm" data-b="tab" data-v="camps">⛺ Book a camp slot</button><button class="cn-ghost sm" data-b="dout">Remove me</button></div>') :
        card('<b>Register as a voluntary donor</b><div class="cn-row2"><label>Name<input id="dn-n"></label><label>Blood group<select id="dn-g">' + opts(GROUPS) + '<option value="">Don\'t know</option></select></label><label>Sex<select id="dn-s"><option value="M">Male</option><option value="F">Female</option></select></label><label>Age<input id="dn-a" type="number"></label><label>Mobile<input id="dn-m" type="tel"></label><label>District<select id="dn-d">' + opts(DISTRICTS) + '</select></label><label>Last donation<input id="dn-l" type="date"></label></div><label class="cn-chk"><input type="checkbox" id="dn-c" checked> Alert me when a patient near me needs my blood group</label><button class="cn-btn sm" data-b="dreg">Register</button><div class="cn-mini">Don\'t know your group? It is tested free when you donate, and added to your card.</div>')) +
      card('<b>Can I donate today?</b><div class="cn-row2"><label>Age<input id="ef-a" type="number" value="' + esc(f.age || (me ? me.age : "") || "") + '"></label><label>Sex<select id="ef-s">' + opts([["M", "Male"], ["F", "Female"]], f.sex || (me ? me.sex : "M")) + '</select></label><label>Weight (kg)<input id="ef-w" type="number" value="' + esc(f.wt || "") + '"></label><label>Haemoglobin (g/dL), if known<input id="ef-h" type="number" step="0.1" value="' + esc(f.hb || "") + '"></label><label>Last donation (if any)<input id="ef-l" type="date" value="' + esc(f.last || (me && me.last) || "") + '"></label></div><div class="cn-checks"><label class="cn-chk"><input type="checkbox" id="ef-f"' + (f.first ? " checked" : "") + '> This is my first donation</label><label class="cn-chk"><input type="checkbox" id="ef-i"' + (f.ill ? " checked" : "") + '> I am unwell or started new medicines recently</label><label class="cn-chk"><input type="checkbox" id="ef-t"' + (f.tat ? " checked" : "") + '> Tattoo, piercing or acupuncture in the last 12 months</label><label class="cn-chk"><input type="checkbox" id="ef-p"' + (f.preg ? " checked" : "") + '> Pregnant or breastfeeding</label></div><button class="cn-btn sm" data-b="elig">Check</button>' +
        (res ? (res.ok ? '<div class="cn-alert green"><b>Yes — you can most likely donate.</b> The blood centre will check BP, pulse, temperature and haemoglobin before donation. Eat a meal and drink water before you come.</div>' : '<div class="cn-alert amber"><b>Not today.</b><br>' + res.why.map(esc).join("<br>") + "</div>") : "")) +
      (hist.length ? '<h2 class="cn-h2">My donations</h2><div class="cn-tbl"><table><tr><th>Date</th><th>Bag</th><th>Where</th><th>Status</th><th></th></tr>' + hist.map(function (c) { return "<tr><td>" + fmt(c.d) + "</td><td>" + esc(c.bag) + "</td><td>" + esc(DB.centres[c.c].name) + (c.src !== "Walk-in" ? "<br><small>" + esc(c.src) + "</small>" : "") + "</td><td>" + (c.st === "Released" ? pill("Used for patients", "green") : c.st === "Discarded" ? pill("Please contact the centre", "amber") : pill("Being tested", "blue")) + '</td><td><button class="cn-ghost sm" data-b="cert" data-id="' + c.id + '">🏅 Certificate</button></td></tr>'; }).join("") + "</table></div>" : "") +
      '<h2 class="cn-h2">Before and after you donate</h2><div class="cn-grid">' + [["🍽️", "Before", "Eat a light meal and drink 2 glasses of water. Sleep well the night before. Bring an ID."], ["🩹", "After", "Rest 10 minutes and have the snack offered. Keep the bandage on for 4 hours. Avoid heavy exercise today."], ["💧", "The next day", "Drink extra fluids. Eat iron-rich food — green leafy vegetables, jaggery, pulses, eggs or meat."], ["📞", "Feeling dizzy?", "Lie down with legs raised. Call the blood centre if you feel unwell later."]].map(function (x) { return '<div class="cn-pk"><span>' + x[0] + "</span><b>" + x[1] + "</b><small>" + x[2] + "</small></div>"; }).join("") + "</div>";
  }
  function badge(n) { var b = n >= 50 ? ["🏆", "Gold donor"] : n >= 25 ? ["🥈", "Silver donor"] : n >= 10 ? ["🥉", "Bronze donor"] : n >= 1 ? ["❤️", "Life saver"] : null; return b ? '<div class="cn-tags">' + pill(b[0] + " " + b[1], "violet") + "</div>" : ""; }

  /* ================================= CAMPS ================================ */
  var CHECK = [["perm", "Camp permission from the licensing authority"], ["mo", "Medical officer and staff assigned"], ["staff", "Counsellor and registration desk"], ["food", "Refreshments for donors"], ["cold", "Cold boxes, bags and kits packed"]];
  function vCamps() {
    var me = myDonor(), C = DB.me ? DB.centres[DB.me] : null, up = DB.camps.filter(function (c) { return c.date >= T() && !c.done; }).sort(function (a, b) { return a.date < b.date ? -1 : 1; }), past = DB.camps.filter(function (c) { return c.done || c.date < T(); }).sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    var my = C ? up.filter(function (c) { return c.c === C.id; }) : [], dueRec = C ? DB.camps.filter(function (c) { return c.c === C.id && !c.done && c.date <= T(); }) : [];
    return hero("Donation camps", "Give blood close to home", "Camps are held at colleges, offices, panchayat halls and factories. Book a slot so the team knows how many donors to expect. Blood centres plan camps here and record what was collected.") +
      '<h2 class="cn-h2">Upcoming camps</h2>' + (up.length ? '<div class="cn-plist bk-list">' + up.map(function (c) { var j = me && c.booked.indexOf(me.id) >= 0; return '<div class="cn-fac"><div class="cn-fac-ic bk-ic">⛺</div><div class="cn-fac-b"><b>' + fmt(c.date) + " · " + esc(c.place) + '</b><div class="cn-mini">By ' + esc(DB.centres[c.c].name) + " with " + esc(c.org) + " · 9 AM – 4 PM · " + c.booked.length + " booked" + '</div><div class="cn-acts">' + (j ? pill("✓ You are booked", "green") + ' <button class="cn-ghost sm" data-b="unbook" data-id="' + c.id + '">Cancel</button>' : '<select id="sl-' + c.id + '">' + opts(["9–11 AM", "11 AM–1 PM", "2–4 PM"]) + '</select><button class="cn-ghost sm" data-b="book" data-id="' + c.id + '">Book a slot</button>') + "</div></div></div>"; }).join("") + "</div>" : '<div class="cn-empty">No camps planned yet.</div>') +
      (C ? '<h2 class="cn-h2">Plan a camp — ' + esc(C.name) + "</h2>" + (C.bsu ? '<div class="cn-mini">Storage units do not collect blood. Camps are run by the mother centre.</div>' :
        card('<div class="cn-row2"><label>Date<input id="cm-d" type="date" min="' + T() + '"></label><label>Place<input id="cm-p" placeholder="Hall, college, office"></label><label>Organiser<input id="cm-o" placeholder="NSS unit, company, mandal"></label><label>Target units<input id="cm-t" type="number" value="60"></label></div><button class="cn-btn sm" data-b="campadd">+ Add camp</button><div class="cn-mini">A camp needs prior permission from the State drug licensing authority, a medical officer on site and a cold chain back to the centre.</div>') +
        my.map(function (c) { var d = CHECK.filter(function (k) { return c.check[k[0]]; }).length; return card('<div class="cn-row"><b>' + fmt(c.date) + " · " + esc(c.place) + "</b>" + pill(d + "/5 ready", d === 5 ? "green" : "amber") + '</div><div class="cn-mini">Target ' + c.target + " units · " + c.booked.length + ' donors booked on the portal</div><div class="cn-checks">' + CHECK.map(function (k) { return '<label class="cn-chk"><input type="checkbox" data-b="ck" data-id="' + c.id + '" data-v="' + k[0] + '"' + (c.check[k[0]] ? " checked" : "") + "> " + k[1] + "</label>"; }).join("") + "</div>"); }).join("") +
        dueRec.map(function (c) { return card('<b>Record collection — ' + esc(c.place) + " (" + fmt(c.date) + ')</b><div class="cn-row2"><label>Bags collected<input id="rc-n-' + c.id + '" type="number" min="0" value="' + Math.round(c.target * 0.85) + '"></label><label>Donors deferred<input id="rc-d-' + c.id + '" type="number" min="0" value="' + Math.round(c.target * 0.15) + '"></label></div><button class="cn-btn sm" data-b="camprec" data-id="' + c.id + '">Save — bags go to testing</button>', "bk-form"); }).join("")) : '<div class="cn-mini" style="margin-top:12px">Blood centre staff: sign in on the <a href="#" data-b="tab" data-v="desk">Centre desk</a> to plan camps.</div>') +
      (past.length ? '<h2 class="cn-h2">Past camps</h2><div class="cn-tbl"><table><tr><th>Date</th><th>Place</th><th>Centre</th><th>Target</th><th>Collected</th><th>Deferred</th></tr>' + past.map(function (c) { return "<tr><td>" + fmt(c.date) + "</td><td>" + esc(c.place) + "</td><td>" + esc(DB.centres[c.c].name) + "</td><td>" + c.target + "</td><td><b>" + (c.done ? c.done.coll : "—") + "</b>" + (c.done ? " (" + Math.round(c.done.coll / c.target * 100) + "%)" : "") + "</td><td>" + (c.done ? c.done.def : "—") + "</td></tr>"; }).join("") + "</table></div>" : "");
  }

  /* ============================= HOSPITAL DESK ============================ */
  function hospOptions() { var l = HOSPS.slice(); try { var h = JSON.parse(localStorage.getItem("bh-hosp-v1") || "{}"); if (h.hospMe && l.indexOf(h.hospMe.name) < 0) l.unshift(h.hospMe.name); } catch (e) {} return l; }
  function vHosp() {
    var H = DB.hosp;
    if (!H) return hero("For hospitals", "Blood requisitions without phone calls", "Send the requisition with the patient's details to the blood centre, track cross-matching, see the bag numbers issued, and record the transfusion and any reaction.") + card('<b>Which hospital are you?</b><div class="cn-row2"><label>Hospital<select id="hh-s">' + opts(hospOptions()) + '</select></label><label>Or type a name<input id="hh-n" placeholder="Hospital name"></label></div><button class="cn-btn sm" data-b="hin">Open hospital desk</button>');
    var mine = DB.reqs.filter(function (r) { return r.hosp === H; }).slice().reverse(), open = mine.filter(function (r) { return r.st !== "Issued" && r.st !== "Rejected"; }), given = mine.filter(function (r) { return r.st === "Issued"; });
    return '<div class="cn-row"><div><div class="cn-eye dark">Hospital desk</div><h2 class="cn-h2 m0">' + esc(H) + '</h2></div><button class="cn-ghost" data-b="hout">Change hospital</button></div>' +
      '<div class="cn-kpis">' + kpi(open.length, "Requests in progress", open.length ? "warn" : "") + kpi(open.filter(function (r) { return /Emergency/.test(r.urg); }).length, "Emergency", open.some(function (r) { return /Emergency/.test(r.urg); }) ? "bad" : "") + kpi(given.filter(function (r) { return !r.txn; }).length, "Issued — transfusion to record") + kpi(DB.hv.filter(function (h) { return h.hosp === H; }).length, "Reactions reported") + "</div>" +
      '<h2 class="cn-h2">New blood requisition</h2>' + card('<div class="cn-row2"><label>Patient name<input id="hr-p"></label><label>Age<input id="hr-a" type="number" min="0"></label><label>Sex<select id="hr-s"><option value="F">Female</option><option value="M">Male</option></select></label><label>IP / ward no.<input id="hr-w"></label><label>Blood group<select id="hr-g">' + opts(GROUPS) + '</select></label><label>Component<select id="hr-c">' + opts(COMP.map(function (c) { return [c[0], c[1]]; }), "prbc") + '</select></label><label>Units<input id="hr-u" type="number" value="1" min="1" max="20"></label><label>Urgency<select id="hr-x">' + opts(URG) + '</select></label><label>Blood centre<select id="hr-b">' + centreList().map(function (C) { return '<option value="' + C.id + '">' + esc(C.name) + "</option>"; }).join("") + '</select></label><label>Doctor<input id="hr-d" placeholder="Name & department"></label></div><label class="cn-lab">Indication / diagnosis<input id="hr-i" placeholder="e.g. Hb 6.2 g/dL, PPH, surgery, platelets 15,000"></label><label class="cn-chk"><input type="checkbox" id="hr-r"> Patient\'s sample (EDTA + plain tube) labelled with name, IP no. and date, sent with the signed form</label><button class="cn-btn sm" data-b="hsend">Send to blood centre</button><div id="hr-stock" class="cn-mini"></div>') +
      '<h2 class="cn-h2">Requests</h2>' + (mine.length ? mine.map(function (r) {
        return card('<div class="cn-row"><div>' + (/Emergency/.test(r.urg) ? pill("Emergency", "red") + " " : "") + "<b>" + esc(r.units + " × " + r.g + " " + cname(r.comp)) + "</b> for " + esc(r.patient) + (r.age ? ", " + r.age : "") + '<div class="cn-mini">' + esc(DB.centres[r.c].name) + " · " + esc(r.code) + " · sent " + when(r.t0) + (r.ind ? " · " + esc(r.ind) : "") + "</div></div>" + stPill(r.st) + "</div>" + (r.st === "Rejected" ? '<div class="cn-alert red">Not accepted: ' + esc(r.reason || "") + "</div>" : steps(r.st)) +
          (r.st === "Issued" ? '<div class="cn-mini">Bags: <b>' + esc(r.uids.join(", ")) + "</b> · issued " + when(r.tIss) + "</div>" + (r.txn ? '<div class="cn-mini">Transfused ' + when(r.txn.t) + " · reaction: <b>" + esc(r.txn.re) + "</b></div>" :
            '<div class="cn-row2"><label>Reaction during / after transfusion<select id="tx-' + r.id + '">' + opts(REACT) + '</select></label><label>Notes<input id="tn-' + r.id + '" placeholder="vitals, action taken"></label></div><button class="cn-ghost sm" data-b="txn" data-id="' + r.id + '">Record transfusion</button><div class="cn-mini">If a reaction starts: stop the transfusion, keep the IV line open with normal saline, call the doctor, and send the bag and a fresh sample back to the blood centre.</div>') : ""), /Emergency/.test(r.urg) && r.st !== "Issued" ? "hs-p1" : "");
      }).join("") : '<div class="cn-empty">No requisitions yet.</div>');
  }

  /* ============================== CENTRE DESK ============================= */
  function vDesk() {
    if (!DB.me) return hero("For blood centres", "Run your blood centre in one place", "Stock by bag with expiry, requests from hospitals and families, donor screening and collection, mandatory TTI testing, component separation, transfers to storage units and emergency donor alerts.") +
      '<div class="cn-plist bk-list">' + centreList().map(function (C) { return '<div class="cn-fac"><div class="cn-fac-ic bk-ic">🏦</div><div class="cn-fac-b"><b>' + esc(C.name) + '</b><div class="cn-mini">' + esc(C.type + " · " + C.d + " · licence " + C.lic) + '</div><div class="cn-acts"><button class="cn-btn sm" data-b="bme" data-id="' + C.id + '">Sign in</button></div></div></div>'; }).join("") + "</div>" +
      card('<b>Register a blood centre</b><div class="cn-row2"><label>Name<input id="rg-n"></label><label>District<select id="rg-d">' + opts(DISTRICTS) + '</select></label><label>Category<select id="rg-t">' + opts(["Government", "Indian Red Cross", "Charitable trust", "Private", "Blood storage unit"]) + '</select></label><label>Drug licence no.<input id="rg-l"></label><label>Phone<input id="rg-p" type="tel"></label></div><button class="cn-btn sm" data-b="creg">Register</button><div class="cn-mini">A blood centre needs a licence under the Drugs and Cosmetics Rules. The State licensing authority verifies it before the centre goes live on e-RaktKosh.</div>');
    var C = DB.centres[DB.me];
    var head = '<div class="cn-row"><div><div class="cn-eye dark">Centre desk · ' + esc(C.type) + '</div><h2 class="cn-h2 m0">' + esc(C.name) + '</h2><div class="cn-mini">Licence ' + esc(C.lic) + " · " + esc(C.d) + '</div></div><button class="cn-ghost" data-b="bout">Sign out</button></div><div class="cn-chips wrap bk-sub">' + SUBS.map(function (s) { var n = s[0] === "req" ? openReqs(C.id).length : s[0] === "test" ? DB.cols.filter(function (x) { return x.c === C.id && x.st === "Awaiting tests"; }).length : s[0] === "xfer" ? DB.xfer.filter(function (x) { return (x.from === C.id && x.st === "Requested") || (x.to === C.id && x.st === "Dispatched"); }).length : 0; return '<button class="cn-chip' + (ST.sub === s[0] ? " on" : "") + '" data-b="sub" data-v="' + s[0] + '">' + s[1] + (n ? ' <span class="bk-cnt">' + n + "</span>" : "") + "</button>"; }).join("") + "</div>";
    var b = ST.sub === "req" ? dReq(C) : ST.sub === "inv" ? dInv(C) : ST.sub === "col" ? dCol(C) : ST.sub === "test" ? dTest(C) : ST.sub === "xfer" ? dXfer(C) : ST.sub === "donors" ? dDonors(C) : dOv(C);
    return head + b;
  }
  function openReqs(c) { return DB.reqs.filter(function (r) { return r.c === c && r.st !== "Issued" && r.st !== "Rejected"; }).concat(ccList().filter(function (r) { return !r.done; }).map(function (r, i) { return { cc: r, ccI: ccList().indexOf(r) }; })); }
  function grid(C) {
    return '<div class="cn-tbl"><table class="bk-grid"><tr><th>Group</th>' + COMP.map(function (c) { return "<th>" + c[1] + "</th>"; }).join("") + "</tr>" + GROUPS.map(function (g) { return "<tr><th>" + g + "</th>" + COMP.map(function (c) { var n = avail(C.id, g, c[0]), x = units(C.id, function (u) { return u.st === "Available" && u.g === g && u.comp === c[0] && dleft(u.exp) <= 3; }).length; var low = (c[0] === "prbc" && n < 3) || (c[0] !== "prbc" && c[0] !== "cryo" && n === 0); return '<td class="' + (n === 0 ? "z" : low ? "l" : "") + '" title="' + esc(g + " " + c[1] + ": " + n + " available" + (x ? ", " + x + " expiring within 3 days" : "")) + '"><b>' + n + "</b>" + (x ? ' <small class="bk-x">⏳' + x + "</small>" : "") + "</td>"; }).join("") + "</tr>"; }).join("") + '</table></div><div class="cn-mini">Units available now. Red: none · amber: low · ⏳ expiring within 3 days. Shelf life: red cells 42 days, whole blood 35, platelets 5, plasma and cryo 1 year frozen.</div>';
  }
  function dOv(C) {
    var rq = openReqs(C.id), av = units(C.id, function (u) { return u.st === "Available"; }), rc = av.filter(function (u) { return u.comp === "prbc" || u.comp === "wb"; }).length;
    var exp3 = av.filter(function (u) { return dleft(u.exp) <= 3; }), q = DB.cols.filter(function (x) { return x.c === C.id && x.st === "Awaiting tests"; }).length;
    var lowG = GROUPS.filter(function (g) { return avail(C.id, g, "prbc") + avail(C.id, g, "wb") < 3; });
    var tl = DB.temps.filter(function (t) { return t.c === C.id; }).slice(-5).reverse(), last = tl[0], bad = last && (last.fr < 2 || last.fr > 6 || last.pl < 20 || last.pl > 24 || last.dz > -30);
    var att = [];
    rq.forEach(function (r) { if (!r.cc && /Emergency/.test(r.urg)) att.push(["🚨", "Emergency: " + r.units + " × " + r.g + " " + cname(r.comp) + " for " + r.patient + " — " + r.st, "req"]); });
    if (exp3.length) att.push(["⏳", exp3.length + " unit(s) expire within 3 days — issue these first or offer them to another centre", "inv"]);
    if (lowG.length) att.push(["📉", "Red cells low for " + lowG.join(", ") + " — alert donors or plan a camp", "donors"]);
    if (q) att.push(["🧪", q + " bag(s) waiting for TTI tests", "test"]);
    DB.xfer.filter(function (x) { return x.from === C.id && x.st === "Requested"; }).forEach(function (x) { att.push(["🚚", DB.centres[x.to].name + " asked for " + x.units + " × " + x.g + " " + cname(x.comp), "xfer"]); });
    return '<div class="cn-kpis">' + kpi(rc, "Red-cell units available") + kpi(rq.length, "Open requests", rq.length ? "warn" : "") + kpi(rq.filter(function (r) { return !r.cc && /Emergency/.test(r.urg); }).length, "Emergency", rq.some(function (r) { return !r.cc && /Emergency/.test(r.urg); }) ? "bad" : "") + kpi(exp3.length, "Expiring ≤ 3 days", exp3.length ? "warn" : "") + kpi(q, "Bags in quarantine (testing)") + kpi(lowG.length, "Groups low on red cells", lowG.length ? "bad" : "") + "</div>" +
      '<h2 class="cn-h2">Needs attention</h2>' + (att.length ? '<div class="bk-att">' + att.map(function (a) { return '<button data-b="sub" data-v="' + a[2] + '"><span>' + a[0] + "</span>" + esc(a[1]) + " →</button>"; }).join("") + "</div>" : '<div class="cn-empty">All clear.</div>') +
      '<h2 class="cn-h2">Stock by group and component</h2>' + grid(C) +
      '<h2 class="cn-h2">Cold chain — storage temperatures</h2>' + card((bad ? '<div class="cn-alert red"><b>Temperature out of range in the last reading.</b> Move units to a working unit, check the alarm and record the incident.</div>' : "") + '<div class="cn-row2"><label>Blood bank refrigerator (2–6 °C)<input id="tp-f" type="number" step="0.1" value="4.0"></label><label>Platelet incubator (20–24 °C)<input id="tp-p" type="number" step="0.1" value="22.0"></label><label>Deep freezer (−30 °C or colder)<input id="tp-z" type="number" step="1" value="-35"></label></div><button class="cn-ghost sm" data-b="temp">Log reading</button><div class="cn-mini">Record at least twice a day.</div>' + (tl.length ? '<div class="cn-tbl" style="margin-top:8px"><table><tr><th>Time</th><th>Refrigerator</th><th>Platelets</th><th>Freezer</th></tr>' + tl.map(function (t) { var f = function (v, lo, hi) { return '<td class="' + (v < lo || v > hi ? "bk-bad" : "") + '">' + v + " °C</td>"; }; return "<tr><td>" + when(t.t) + "</td>" + f(t.fr, 2, 6) + f(t.pl, 20, 24) + f(t.dz, -99, -30) + "</tr>"; }).join("") + "</table></div>" : ""));
  }
  function reqCard(r, C) {
    if (r.cc) { var c = r.cc, can = alloc(C.id, c.g, "prbc", c.units).length >= c.units; return card('<div class="cn-row"><div>' + pill("Command Centre", "violet") + " <b>" + esc(c.units + " × " + c.g + " Packed red cells") + "</b> for " + esc(ccName(c)) + '<div class="cn-mini">High-risk citizen flagged by the state Command Centre · ' + esc(c.hosp || "") + " · compatible in stock: " + availOk(C.id, c.g, "prbc") + '</div></div>' + pill("Requested", "amber") + '</div><div class="cn-acts"><button class="cn-btn sm" data-b="ccissue" data-id="' + r.ccI + '"' + (can ? "" : " disabled") + ">Cross-match & issue</button>" + (can ? "" : '<span class="cn-mini">Not enough compatible stock — ask another centre or alert donors.</span>') + "</div>"); }
    var k = RS.indexOf(r.st), cand = alloc(C.id, r.g, r.comp, r.units), short = r.units - cand.length;
    var acts = "";
    if (r.st === "Requested") acts = '<button class="cn-btn sm" data-b="rstep" data-id="' + r.id + '">✓ Sample & form received</button><select id="rj-' + r.id + '">' + opts(["No signed requisition", "Sample not labelled / mismatched", "Sample haemolysed — send fresh sample", "Not available — referred to another centre"]) + '</select><button class="cn-ghost sm" data-b="rrej" data-id="' + r.id + '">Reject</button>';
    else if (r.st === "Sample received") acts = '<button class="cn-btn sm" data-b="rxm" data-id="' + r.id + '"' + (cand.length ? "" : " disabled") + ">Group, cross-match & reserve " + Math.min(r.units, cand.length) + " unit(s)</button>" + (short > 0 ? '<span class="cn-mini">Short by ' + short + ' — </span><button class="cn-ghost sm" data-b="rsos" data-id="' + r.id + '">🚨 Alert donors</button><button class="cn-ghost sm" data-b="rxf" data-id="' + r.id + '">🚚 Ask another centre</button>' : "");
    else if (r.st === "Cross-matched & reserved") acts = '<button class="cn-btn sm" data-b="rissue" data-id="' + r.id + '">Issue & print slip</button><button class="cn-ghost sm" data-b="runres" data-id="' + r.id + '">Release reservation</button>';
    return card('<div class="cn-row"><div>' + (/Emergency/.test(r.urg) ? pill("Emergency", "red") + " " : "") + pill(r.src === "hospital" ? "Hospital" : r.src === "family" ? "Family" : "Other", r.src === "hospital" ? "blue" : "") + " <b>" + esc(r.units + " × " + r.g + " " + cname(r.comp)) + "</b> for " + esc(r.patient) + (r.age ? " (" + r.age + (r.sex ? ", " + r.sex : "") + ")" : "") + '<div class="cn-mini">' + esc(r.from) + " · " + esc(r.urg) + " · " + esc(r.code) + " · waiting " + Math.max(1, Math.round((Date.now() - r.t0) / 60000)) + " min" + (r.ind ? " · " + esc(r.ind) : "") + (r.doc ? " · " + esc(r.doc) : "") + (r.mobile ? " · 📞 " + esc(r.mobile) : "") + '</div><div class="cn-mini">Compatible in stock: <b>' + availOk(C.id, r.g, r.comp) + "</b> (" + esc(r.g) + " itself: " + avail(C.id, r.g, r.comp) + ")" + (r.uids.length ? " · reserved: " + esc(r.uids.join(", ")) : "") + "</div></div>" + stPill(r.st) + "</div>" + steps(r.st) + '<div class="cn-acts">' + acts + "</div>", /Emergency/.test(r.urg) ? "hs-p1" : "");
  }
  function dReq(C) {
    var rq = openReqs(C.id).sort(function (a, b) { var ua = a.cc ? 1 : URG.indexOf(a.urg), ub = b.cc ? 1 : URG.indexOf(b.urg); return ua - ub; }), done = DB.reqs.filter(function (r) { return r.c === C.id && (r.st === "Issued" || r.st === "Rejected"); }).slice().reverse().slice(0, 15);
    return '<h2 class="cn-h2">Open requests (' + rq.length + ")</h2>" + (rq.length ? rq.map(function (r) { return reqCard(r, C); }).join("") : '<div class="cn-empty">No open requests.</div>') +
      '<div class="cn-mini">Units are chosen first-expiry-first-out, same group before compatible groups. In a life-threatening emergency, group O red cells may be released before the cross-match is complete on the doctor\'s written request.</div>' +
      (done.length ? '<h2 class="cn-h2">Recently closed</h2><div class="cn-tbl"><table><tr><th>When</th><th>Patient</th><th>Need</th><th>From</th><th>Result</th></tr>' + done.map(function (r) { return "<tr><td>" + when(r.tIss || r.t0) + "</td><td>" + esc(r.patient) + "</td><td>" + esc(r.units + " × " + r.g + " " + cname(r.comp)) + "</td><td>" + esc(r.from) + "</td><td>" + stPill(r.st) + (r.st === "Issued" ? "<br><small>" + esc(r.uids.join(", ")) + "</small>" : r.reason ? "<br><small>" + esc(r.reason) + "</small>" : "") + "</td></tr>"; }).join("") + "</table></div>" : "");
  }
  function dInv(C) {
    var F = ST.inv, list = units(C.id, function (u) { return (!F.g || u.g === F.g) && (!F.comp || u.comp === F.comp) && (F.st === "Expiring" ? u.st === "Available" && dleft(u.exp) <= 7 : !F.st || u.st === F.st); }).sort(function (a, b) { return a.exp < b.exp ? -1 : 1; });
    return '<h2 class="cn-h2">Stock by group and component</h2>' + grid(C) +
      '<h2 class="cn-h2">Units (bag level)</h2><div class="cn-row2"><label>Group<select data-b="if" data-v="g"><option value="">All</option>' + opts(GROUPS, F.g) + '</select></label><label>Component<select data-b="if" data-v="comp"><option value="">All</option>' + opts(COMP.map(function (c) { return [c[0], c[1]]; }), F.comp) + '</select></label><label>Status<select data-b="if" data-v="st">' + opts([["Available", "Available"], ["Expiring", "Expiring in 7 days"], ["Reserved", "Reserved"], ["Issued", "Issued"], ["Transferred", "Transferred out"], ["Expired", "Expired"], ["Discarded", "Discarded"], ["", "All"]], F.st) + "</select></label></div>" +
      '<div class="cn-mini">' + list.length + " unit(s)" + (list.length > 80 ? " · showing the first 80 by expiry" : "") + "</div>" +
      (list.length ? '<div class="cn-tbl"><table><tr><th>Bag / unit</th><th>Group</th><th>Component</th><th>Collected</th><th>Expires</th><th>Status</th><th></th></tr>' + list.slice(0, 80).map(function (u) { var d = dleft(u.exp); return '<tr class="' + (u.st === "Available" && d <= 3 ? "cn-low" : "") + '"><td>' + esc(u.id) + "</td><td><b>" + u.g + "</b></td><td>" + cname(u.comp) + "</td><td>" + fmtS(u.coll) + "</td><td>" + fmtS(u.exp) + (u.st === "Available" ? "<br><small>" + (d <= 0 ? "today" : d + " day" + (d > 1 ? "s" : "")) + "</small>" : "") + "</td><td>" + stPill(u.st) + "</td><td>" + (u.st === "Available" ? '<select id="wd-' + esc(u.id) + '">' + opts(WASTE.slice(1)) + '</select> <button class="cn-ghost sm" data-b="discard" data-id="' + esc(u.id) + '">Discard</button>' : "") + "</td></tr>"; }).join("") + "</table></div>" : '<div class="cn-empty">No units match.</div>');
  }
  function screen(f) {
    var w = [], defer = null;
    if (f.age < 18 || f.age > 65) w.push(["Age outside 18–65", null]);
    if (f.wt < 45) w.push(["Weight below 45 kg", null]);
    if (f.hb < 12.5) w.push(["Haemoglobin below 12.5 g/dL", 90]);
    if (f.sys < 100 || f.sys > 140 || f.dia < 60 || f.dia > 90) w.push(["Blood pressure outside 100–140 / 60–90", 1]);
    if (f.pulse < 60 || f.pulse > 100) w.push(["Pulse outside 60–100", 1]);
    if (f.temp > 37.5) w.push(["Temperature raised", 14]);
    if (f.last && addDays(gap(f.sex), f.last) > T()) w.push(["Last donation less than " + gap(f.sex) + " days ago", dleft(addDays(gap(f.sex), f.last))]);
    if (f.ill) w.push(["Illness / antibiotics", 14]); if (f.tat) w.push(["Tattoo / piercing within 12 months", 365]); if (f.preg) w.push(["Pregnant / breastfeeding", null]); if (f.surg) w.push(["Major surgery within 12 months", 365]);
    var days = w.map(function (x) { return x[1]; }).filter(function (x) { return x; });
    if (days.length) defer = addDays(Math.max.apply(null, days));
    return { ok: !w.length, why: w.map(function (x) { return x[0]; }), defer: defer, vol: f.wt >= 55 ? 450 : 350 };
  }
  function dCol(C) {
    if (C.bsu) return '<div class="cn-alert amber">This is a blood storage unit. It stores and issues blood received from its mother centre (' + esc(DB.centres[C.bsu] ? DB.centres[C.bsu].name : "") + ") and does not collect donations.</div>";
    var f = ST.sc || {}, res = ST.scr, todays = DB.cols.filter(function (x) { return x.c === C.id && x.d === T(); }).slice().reverse();
    return '<h2 class="cn-h2">1 · Donor registration & screening</h2>' + card('<div class="cn-row2"><label>Find donor by mobile<input id="sc-q" placeholder="98xx xxx xxx" value="' + esc(f.mobile || "") + '"></label><label>&nbsp;<button class="cn-ghost sm" data-b="sfind">Look up</button></label></div>' +
      '<div class="cn-row2"><label>Name<input id="sc-n" value="' + esc(f.name || "") + '"></label><label>Mobile<input id="sc-m" value="' + esc(f.mobile || "") + '"></label><label>Sex<select id="sc-s">' + opts([["M", "Male"], ["F", "Female"]], f.sex || "M") + '</select></label><label>Age<input id="sc-a" type="number" value="' + esc(f.age || "") + '"></label><label>Blood group (if known)<select id="sc-g"><option value="">Unknown</option>' + opts(GROUPS, f.g || "") + '</select></label><label>Last donation<input id="sc-l" type="date" value="' + esc(f.last || "") + '"></label><label>Weight (kg)<input id="sc-w" type="number" value="' + esc(f.wt || "") + '"></label><label>Haemoglobin (g/dL)<input id="sc-h" type="number" step="0.1" value="' + esc(f.hb || "") + '"></label><label>BP systolic<input id="sc-bs" type="number" value="' + esc(f.sys || "") + '"></label><label>BP diastolic<input id="sc-bd" type="number" value="' + esc(f.dia || "") + '"></label><label>Pulse /min<input id="sc-p" type="number" value="' + esc(f.pulse || "") + '"></label><label>Temperature (°C)<input id="sc-t" type="number" step="0.1" value="' + esc(f.temp || "36.8") + '"></label></div>' +
      '<div class="cn-checks"><label class="cn-chk"><input type="checkbox" id="sc-i"' + (f.ill ? " checked" : "") + '> Fever, illness or antibiotics in the last 2 weeks</label><label class="cn-chk"><input type="checkbox" id="sc-ta"' + (f.tat ? " checked" : "") + '> Tattoo / piercing in 12 months</label><label class="cn-chk"><input type="checkbox" id="sc-su"' + (f.surg ? " checked" : "") + '> Major surgery in 12 months</label><label class="cn-chk"><input type="checkbox" id="sc-pr"' + (f.preg ? " checked" : "") + '> Pregnant / breastfeeding</label><label class="cn-chk"><input type="checkbox" id="sc-c"' + (f.consent !== false ? " checked" : "") + '> Donor has read the information and signed consent</label></div><button class="cn-btn sm" data-b="screen">Screen donor</button>' +
      (res ? (res.ok ? '<div class="cn-alert green"><b>Fit to donate.</b> Suggested bag volume: ' + res.vol + " ml.</div>" : '<div class="cn-alert amber"><b>Defer.</b> ' + res.why.map(esc).join(" · ") + (res.defer ? "<br>Can return from " + fmt(res.defer) + "." : "<br>Permanent or long-term deferral — explain kindly and thank the donor.") + "</div>") : ""), "bk-form") +
      (res && res.ok ? '<h2 class="cn-h2">2 · Collection</h2>' + card('<div class="cn-row2"><label>Bag type<select id="cl-b">' + opts([["triple", "Triple (red cells + plasma + platelets)"], ["quadruple", "Quadruple (+ cryoprecipitate)"], ["double", "Double (red cells + plasma)"], ["single", "Single (whole blood)"]], "triple") + '</select></label><label>Volume<select id="cl-v">' + opts([["450", "450 ml"], ["350", "350 ml"]], String(res.vol)) + '</select></label><label>Donation type<select id="cl-t">' + opts(["Voluntary", "Replacement (family / friend)"]) + '</select></label><label>Bag number<input id="cl-n" value="' + esc(C.code + "-…  (auto)") + '" disabled></label></div><button class="cn-btn sm" data-b="collect">Record collection → testing</button><div class="cn-mini">The bag stays in quarantine until all mandatory tests are non-reactive. Separate platelets and plasma within 6–8 hours of collection.</div>') :
        (res ? '<div class="cn-acts"><button class="cn-ghost sm" data-b="sdefer">Save deferral to donor record</button></div>' : "")) +
      '<h2 class="cn-h2">Collected today (' + todays.length + ")</h2>" + (todays.length ? '<div class="cn-tbl"><table><tr><th>Time</th><th>Bag</th><th>Donor</th><th>Group</th><th>Bag type</th><th>Status</th></tr>' + todays.map(function (c) { return "<tr><td>" + hm(c.t) + "</td><td>" + esc(c.bag) + "</td><td>" + esc(c.dname) + "<br><small>" + esc(c.src + " · " + c.vt) + "</small></td><td>" + esc(c.g || "To test") + "</td><td>" + esc(c.bt + ", " + c.vol + " ml") + "</td><td>" + stPill(c.st) + "</td></tr>"; }).join("") + "</table></div>" : '<div class="cn-empty">No collections yet today.</div>');
  }
  function dTest(C) {
    var q = DB.cols.filter(function (x) { return x.c === C.id && x.st === "Awaiting tests"; }), dn = DB.cols.filter(function (x) { return x.c === C.id && x.st !== "Awaiting tests"; }).slice().reverse().slice(0, 12);
    var recall = DB.cols.filter(function (x) { return x.c === C.id && x.st === "Discarded" && x.reactive && !x.counselled; });
    return '<h2 class="cn-h2">Bags in quarantine (' + q.length + ")</h2>" + (q.length ? q.map(function (c) {
      return card('<div class="cn-row"><div><b>' + esc(c.bag) + "</b> · " + esc(c.dname) + '<div class="cn-mini">Collected ' + when(c.t) + " · " + esc(c.bt + ", " + c.vol + " ml") + " · " + esc(c.src) + '</div></div>' + pill("Quarantine", "amber") + '</div><div class="cn-row2"><label>ABO / Rh (forward + reverse)<select id="tg-' + c.id + '">' + opts(GROUPS, c.g || "O+") + '</select></label><label>Antibody screen<select id="ta-' + c.id + '">' + opts(["Negative", "Positive"]) + "</select></label>" + TTI.map(function (x) { return "<label>" + x[1] + '<select id="t' + x[0] + "-" + c.id + '">' + opts(["Non-reactive", "Reactive"]) + "</select></label>"; }).join("") + '</div><div class="cn-acts"><button class="cn-btn sm" data-b="tsave" data-id="' + c.id + '">Save results</button><span class="cn-mini">Non-reactive → components go to stock. Any reactive → whole bag discarded.</span></div>');
    }).join("") : '<div class="cn-empty">No bags waiting for tests.</div>') +
      (recall.length ? '<h2 class="cn-h2">Donors to recall for counselling (confidential)</h2>' + card('<div class="cn-mini">Call the donor privately. Do not share the result with anyone else. Refer for a confirmatory test and counselling (ICTC for HIV; physician for hepatitis, syphilis or malaria).</div><div class="cn-tbl"><table><tr><th>Bag</th><th>Donor</th><th>Mobile</th><th></th></tr>' + recall.map(function (c) { var d = DB.donors.filter(function (x) { return x.id === c.did; })[0] || {}; return "<tr><td>" + esc(c.bag) + "</td><td>" + esc(c.dname) + "</td><td>" + esc(d.mobile || "") + '</td><td><button class="cn-ghost sm" data-b="counsel" data-id="' + c.id + '">✓ Called & referred</button></td></tr>'; }).join("") + "</table></div>") : "") +
      (dn.length ? '<h2 class="cn-h2">Recently processed</h2><div class="cn-tbl"><table><tr><th>Bag</th><th>Group</th><th>Result</th><th>Components made</th></tr>' + dn.map(function (c) { return "<tr><td>" + esc(c.bag) + "</td><td>" + esc(c.g) + "</td><td>" + (c.st === "Released" ? pill("All non-reactive", "green") : pill("Reactive — discarded", "red")) + "</td><td>" + (c.st === "Released" ? BAGS[c.bt].map(cname).join(", ") : "—") + "</td></tr>"; }).join("") + "</table></div>" : "") +
      '<div class="cn-mini">Mandatory on every bag in India: HIV 1 & 2, hepatitis B, hepatitis C, syphilis and malaria, plus ABO/Rh grouping and an irregular antibody screen.</div>';
  }
  function dXfer(C) {
    var inc = DB.xfer.filter(function (x) { return x.from === C.id; }).slice().reverse(), out = DB.xfer.filter(function (x) { return x.to === C.id; }).slice().reverse();
    var others = centreList().filter(function (x) { return x.id !== C.id; });
    var offer = [];
    others.forEach(function (O) { GROUPS.forEach(function (g) { var mineNear = units(C.id, function (u) { return u.st === "Available" && u.g === g && u.comp === "prbc" && dleft(u.exp) <= 10; }).length; if (mineNear && avail(O.id, g, "prbc") < 2) offer.push([O, g, mineNear]); }); });
    return '<h2 class="cn-h2">Ask another centre for stock</h2>' + card('<div class="cn-row2"><label>From<select id="xf-f">' + others.map(function (O) { return '<option value="' + O.id + '"' + (ST.xfFrom === O.id ? " selected" : "") + ">" + esc(O.name) + "</option>"; }).join("") + '</select></label><label>Group<select id="xf-g">' + opts(GROUPS, ST.xfG || "O+") + '</select></label><label>Component<select id="xf-c">' + opts(COMP.map(function (c) { return [c[0], c[1]]; }), ST.xfC || "prbc") + '</select></label><label>Units<input id="xf-u" type="number" min="1" value="' + (ST.xfU || 2) + '"></label></div><label class="cn-lab">Note<input id="xf-n" placeholder="reason, patient code"></label><button class="cn-btn sm" data-b="xreq">Send transfer request</button>' + '<div class="cn-mini">Their available stock: ' + others.map(function (O) { return esc(O.code) + " " + GROUPS.map(function (g) { return g + ":" + avail(O.id, g, "prbc"); }).join(" "); }).join(" · ") + " (red cells)</div>") +
      (offer.length ? '<h2 class="cn-h2">Share before it expires</h2><div class="cn-mini">Your red cells expiring within 10 days, where another centre is short:</div><div class="cn-tags">' + offer.slice(0, 8).map(function (o) { return pill(o[2] + " × " + o[1] + " → " + o[0].code, "amber"); }).join("") + "</div>" : "") +
      '<h2 class="cn-h2">Requests to you</h2>' + (inc.length ? '<div class="cn-tbl"><table><tr><th>When</th><th>To</th><th>Need</th><th>You have</th><th>Status</th><th></th></tr>' + inc.map(function (x) { var have = availOk(C.id, x.g, x.comp); return "<tr><td>" + when(x.t) + "</td><td>" + esc(DB.centres[x.to].name) + (x.note ? "<br><small>" + esc(x.note) + "</small>" : "") + "</td><td>" + esc(x.units + " × " + x.g + " " + cname(x.comp)) + "</td><td>" + have + "</td><td>" + stPill(x.st) + (x.uids.length ? "<br><small>" + esc(x.uids.join(", ")) + "</small>" : "") + "</td><td>" + (x.st === "Requested" ? '<button class="cn-btn sm" data-b="xdis" data-id="' + x.id + '"' + (have ? "" : " disabled") + ">Dispatch " + Math.min(have, x.units) + '</button> <button class="cn-ghost sm" data-b="xdec" data-id="' + x.id + '">Decline</button>' : "") + "</td></tr>"; }).join("") + "</table></div>" : '<div class="cn-empty">No requests from other centres.</div>') +
      '<h2 class="cn-h2">Your requests</h2>' + (out.length ? '<div class="cn-tbl"><table><tr><th>When</th><th>From</th><th>Need</th><th>Status</th><th></th></tr>' + out.map(function (x) { return "<tr><td>" + when(x.t) + "</td><td>" + esc(DB.centres[x.from].name) + "</td><td>" + esc(x.units + " × " + x.g + " " + cname(x.comp)) + "</td><td>" + stPill(x.st) + (x.uids.length ? "<br><small>" + esc(x.uids.join(", ")) + "</small>" : "") + "</td><td>" + (x.st === "Dispatched" ? '<button class="cn-btn sm" data-b="xrec" data-id="' + x.id + '">Received — add to stock</button>' : "") + "</td></tr>"; }).join("") + "</table></div>" : '<div class="cn-empty">You have not asked other centres for stock.</div>') +
      '<div class="cn-mini">Transport red cells and whole blood at 2–10 °C in a validated cold box; platelets at room temperature without ice; plasma frozen.</div>';
  }
  function dDonors(C) {
    var q = ST.dq.toLowerCase(), list = DB.donors.filter(function (d) { return (!ST.dg || d.g === ST.dg) && (!ST.dok || donorOk(d)) && (!q || (d.name + " " + d.mobile + " " + d.town).toLowerCase().indexOf(q) >= 0); });
    var shortReqs = DB.reqs.filter(function (r) { return r.c === C.id && r.st !== "Issued" && r.st !== "Rejected" && alloc(C.id, r.g, r.comp, r.units).length < r.units; });
    var sos = DB.sos.filter(function (s) { return s.c === C.id; }).slice().reverse();
    return '<h2 class="cn-h2">Emergency donor alert (SOS)</h2>' + (shortReqs.length ? shortReqs.map(function (r) { var el = DB.donors.filter(function (d) { return d.call && donorOk(d) && okGroups(r.g, r.comp === "plt" || r.comp === "ffp" || r.comp === "cryo" ? r.comp : "prbc").indexOf(d.g) >= 0 && (d.district === C.d || d.me); }); return card('<div class="cn-row"><div><b>' + esc(r.units + " × " + r.g + " " + cname(r.comp)) + "</b> for " + esc(r.patient) + '<div class="cn-mini">Short by ' + (r.units - alloc(C.id, r.g, r.comp, r.units).length) + " · " + el.length + " eligible donor(s) in " + esc(C.d) + " who agreed to be alerted</div></div>" + '<button class="cn-btn sm" data-b="rsos" data-id="' + r.id + '"' + (el.length ? "" : " disabled") + ">🚨 Alert " + el.length + " donors</button></div>", /Emergency/.test(r.urg) ? "hs-p1" : ""); }).join("") : '<div class="cn-empty">No request is short of stock right now.</div>') +
      (sos.length ? sos.map(function (s) { return card('<b>SOS for ' + esc(s.g) + "</b> · sent " + when(s.t) + '<div class="cn-tbl" style="margin-top:6px"><table><tr><th>Donor</th><th>Group</th><th>Town</th><th>Response</th><th></th></tr>' + s.donors.map(function (x) { var d = DB.donors.filter(function (y) { return y.id === x.did; })[0]; if (!d) return ""; return "<tr><td>" + esc(d.name) + (d.me ? " " + pill("portal user", "blue") : "") + "</td><td>" + d.g + "</td><td>" + esc(d.town || d.district) + "</td><td>" + pill(x.st, x.st === "Coming" || x.st === "Donated" ? "green" : x.st === "Declined" ? "red" : "") + '</td><td><a class="cn-ghost sm" href="tel:' + esc(d.mobile.replace(/[^\d+]/g, "")) + '">📞</a> ' + (x.st !== "Donated" ? '<button class="cn-ghost sm" data-b="sosdon" data-id="' + s.id + '" data-v="' + d.id + '">Donated ✓</button>' : "") + "</td></tr>"; }).join("") + "</table></div>"); }).join("") : "") +
      '<h2 class="cn-h2">Donor registry (' + DB.donors.length + ")</h2>" + '<div class="cn-row2"><label>Search<input data-b="dq" value="' + esc(ST.dq) + '" placeholder="name, mobile, town"></label><label>Group<select data-b="dg"><option value="">All</option>' + opts(GROUPS, ST.dg) + '</select></label><label class="cn-chk" style="flex-direction:row;align-items:center;margin-top:18px"><input type="checkbox" data-b="dok"' + (ST.dok ? " checked" : "") + "> Can donate now</label></div>" +
      '<div class="cn-tbl"><table><tr><th>Donor</th><th>Group</th><th>Town</th><th>Donations</th><th>Last</th><th>Status</th><th></th></tr>' + list.slice(0, 60).map(function (d) { return "<tr><td><b>" + esc(d.name) + "</b>" + (d.me ? " " + pill("portal user", "blue") : "") + "<br><small>" + esc(d.sex === "F" ? "Female" : "Male") + ", " + esc(d.age || "") + "</small></td><td><b>" + esc(d.g || "?") + "</b></td><td>" + esc(d.town || d.district) + "</td><td>" + d.n + "</td><td>" + fmtS(d.last) + "</td><td>" + (d.defer && d.defer > T() ? pill("Deferred to " + fmtS(d.defer), "amber") : donorOk(d) ? pill("Can donate", "green") : pill("From " + fmtS(addDays(gap(d.sex), d.last)), "")) + '</td><td><a class="cn-ghost sm" href="tel:' + esc(d.mobile.replace(/[^\d+]/g, "")) + '">📞 Call</a></td></tr>'; }).join("") + "</table></div>" + (list.length > 60 ? '<div class="cn-mini">Showing 60 of ' + list.length + ".</div>" : "");
  }

  /* =============================== INSIGHTS =============================== */
  function vInsights() {
    var ids = ST.scope === "all" ? Object.keys(DB.centres) : [ST.scope];
    var H = function (k, i) { return sum(ids.map(function (c) { return (DB.hist[c] ? DB.hist[c][k][i] : 0); })); };
    var wk = [0, 1, 2, 3, 4, 5, 6, 7].map(function (i) { return [H("coll", i) + (i === 7 ? sum(ids.map(function (c) { return weekLive(c, "coll"); })) : 0), H("iss", i) + (i === 7 ? sum(ids.map(function (c) { return weekLive(c, "issue"); })) : 0)]; });
    var lab = [0, 1, 2, 3, 4, 5, 6, 7].map(function (i) { return i === 7 ? "This wk" : "−" + (7 - i) + " wk"; });
    var waste = WASTE.map(function (w) { return [w, sum(ids.map(function (c) { return DB.hist[c] ? DB.hist[c].waste[w] || 0 : 0; })) + DB.waste.filter(function (x) { return ids.indexOf(x.c) >= 0 && x.reason === w; }).length]; });
    var tested = sum(ids.map(function (c) { return DB.hist[c] ? DB.hist[c].tti[0] : 0; })) + DB.cols.filter(function (x) { return ids.indexOf(x.c) >= 0 && x.st !== "Awaiting tests"; }).length;
    var reac = sum(ids.map(function (c) { return DB.hist[c] ? DB.hist[c].tti[1] : 0; })) + DB.cols.filter(function (x) { return ids.indexOf(x.c) >= 0 && x.reactive; }).length;
    var vol = sum(ids.map(function (c) { return DB.hist[c] ? DB.hist[c].vol[0] : 0; })) + DB.cols.filter(function (x) { return ids.indexOf(x.c) >= 0 && x.vt === "Voluntary"; }).length, rep = sum(ids.map(function (c) { return DB.hist[c] ? DB.hist[c].vol[1] : 0; })) + DB.cols.filter(function (x) { return ids.indexOf(x.c) >= 0 && x.vt !== "Voluntary"; }).length;
    var collT = sum(wk.map(function (w) { return w[0]; })), wT = sum(waste.map(function (w) { return w[1]; }));
    var em = DB.reqs.filter(function (r) { return ids.indexOf(r.c) >= 0 && /Emergency/.test(r.urg) && r.st === "Issued"; }), em60 = em.filter(function (r) { return r.tIss - r.t0 <= 3600000; }).length;
    var stockG = GROUPS.map(function (g) { return [g, sum(ids.map(function (c) { return avail(c, g, "prbc") + avail(c, g, "wb"); }))]; });
    var daily = Math.max(1, sum([4, 5, 6, 7].map(function (i) { return wk[i][1]; })) / 28);
    var exp = DB.units.filter(function (u) { return ids.indexOf(u.c) >= 0 && u.st === "Available" && dleft(u.exp) <= 3; }).sort(function (a, b) { return a.exp < b.exp ? -1 : 1; });
    var mx = Math.max.apply(null, wk.map(function (w) { return Math.max(w[0], w[1]); }).concat([1]));
    return '<div class="cn-row"><div><div class="cn-eye dark">Insights</div><h2 class="cn-h2 m0">Blood supply at a glance</h2></div><label class="cn-lab" style="min-width:260px">Scope<select data-b="scope">' + opts([["all", "All connected centres"]].concat(centreList().map(function (C) { return [C.id, C.name]; })), ST.scope) + "</select></label></div>" +
      '<div class="cn-kpis">' + kpi(sum(stockG.map(function (x) { return x[1]; })), "Red-cell units available") + kpi((sum(stockG.map(function (x) { return x[1]; })) / daily).toFixed(1) + " days", "Days of cover (red cells)", sum(stockG.map(function (x) { return x[1]; })) / daily < 5 ? "warn" : "") + kpi(collT, "Bags collected · 8 weeks") + kpi(vol + rep ? Math.round(vol / (vol + rep) * 100) + "%" : "—", "Voluntary donations (target 100%)") + kpi(tested ? (reac / tested * 100).toFixed(1) + "%" : "—", "TTI reactive bags") + kpi(wT, "Units wasted · 8 weeks", "warn") + kpi(em.length ? Math.round(em60 / em.length * 100) + "%" : "—", "Emergencies issued within 1 hour") + "</div>" +
      '<div class="bk-two"><div><h2 class="cn-h2">Collections and issues by week</h2><div class="bk-cols" role="img" aria-label="Weekly collections and issues">' + wk.map(function (w, i) { return '<div title="' + esc(lab[i] + ": collected " + w[0] + ", issued " + w[1]) + '"><div class="bk-pair"><i class="a" style="height:' + Math.round(w[0] / mx * 100) + '%"></i><i class="b" style="height:' + Math.round(w[1] / mx * 100) + '%"></i></div><span>' + lab[i] + "</span></div>"; }).join("") + '</div><div class="bk-leg"><span><i class="a"></i>Collected (bags)</span><span><i class="b"></i>Issued (units)</span></div>' +
      '<details class="bk-det"><summary>Table view</summary><div class="cn-tbl"><table><tr><th>Week</th><th>Collected</th><th>Issued</th></tr>' + wk.map(function (w, i) { return "<tr><td>" + lab[i] + "</td><td>" + w[0] + "</td><td>" + w[1] + "</td></tr>"; }).join("") + "</table></div></details></div>" +
      '<div><h2 class="cn-h2">Red cells available by group</h2>' + bars(stockG, "units") + '<div class="cn-mini">Includes whole blood. Days of cover = units ÷ average daily issues over the last 4 weeks.</div></div></div>' +
      '<div class="bk-two"><div><h2 class="cn-h2">Wastage by reason · 8 weeks</h2>' + bars(waste, "units", "w") + '<div class="cn-mini">Expiry is the biggest avoidable loss — issue first-expiry-first-out and share near-expiry units with storage units.</div></div>' +
      '<div><h2 class="cn-h2">Network stock (red cells)</h2><div class="cn-tbl"><table><tr><th>Centre</th>' + GROUPS.map(function (g) { return "<th>" + g + "</th>"; }).join("") + "</tr>" + centreList().map(function (C) { return "<tr><td><small>" + esc(C.name) + "</small></td>" + GROUPS.map(function (g) { var n = avail(C.id, g, "prbc") + avail(C.id, g, "wb"); return '<td class="' + (n === 0 ? "bk-bad" : n < 3 ? "bk-low" : "") + '">' + n + "</td>"; }).join("") + "</tr>"; }).join("") + "</table></div></div></div>" +
      '<h2 class="cn-h2">Expiring within 3 days (' + exp.length + ")</h2>" + (exp.length ? '<div class="cn-tbl"><table><tr><th>Unit</th><th>Centre</th><th>Group</th><th>Component</th><th>Expires</th></tr>' + exp.slice(0, 25).map(function (u) { return "<tr><td>" + esc(u.id) + "</td><td>" + esc(DB.centres[u.c].code) + "</td><td>" + u.g + "</td><td>" + cname(u.comp) + "</td><td>" + fmtS(u.exp) + "</td></tr>"; }).join("") + "</table></div>" : '<div class="cn-empty">Nothing expiring in the next 3 days.</div>') +
      '<div class="cn-mini">Weekly history before this week is sample data; this week adds what was recorded on this device.</div>';
  }

  /* ------------------------------ actions --------------------------------- */
  function req(id) { return DB.reqs.filter(function (r) { return r.id === id; })[0]; }
  function issueUnits(us, why) { us.forEach(function (u) { u.st = "Issued"; u.why = why; u.tIss = Date.now(); }); }
  function slip(r) {
    var C = DB.centres[r.c], us = DB.units.filter(function (u) { return r.uids.indexOf(u.id) >= 0; });
    printHTML('<div style="font-family:system-ui;padding:24px;max-width:720px"><h2 style="margin:0">' + esc(C.name) + "</h2><div>Licence " + esc(C.lic) + " · " + esc(C.ph) + '</div><hr><h3>Blood issue slip · ' + esc(r.code) + "</h3><p><b>Patient:</b> " + esc(r.patient) + (r.age ? ", " + r.age : "") + " · <b>Group:</b> " + esc(r.g) + "<br><b>Hospital:</b> " + esc(r.hosp || r.from) + (r.doc ? " · <b>Doctor:</b> " + esc(r.doc) : "") + '</p><table border="1" cellpadding="6" style="border-collapse:collapse;width:100%"><tr><th>Unit no.</th><th>Group</th><th>Component</th><th>Expiry</th><th>Cross-match</th></tr>' + us.map(function (u) { return "<tr><td>" + esc(u.id) + "</td><td>" + u.g + "</td><td>" + cname(u.comp) + "</td><td>" + fmt(u.exp) + "</td><td>Compatible</td></tr>"; }).join("") + "</table><p>Issued " + new Date().toLocaleString("en-IN") + '</p><p style="font-size:13px">Check patient identity and unit number at the bedside before transfusion. Start within 30 minutes of issue. Watch the patient closely for the first 15 minutes. If any reaction occurs, stop the transfusion and return the bag to the blood centre.</p><br><p>Issued by: ____________ &nbsp;&nbsp; Received by: ____________</p></div>');
  }
  function onClick(e) {
    var t = e.target.closest("[data-b]"); if (!t) return;
    var a = t.getAttribute("data-b"), id = t.getAttribute("data-id"), v = t.getAttribute("data-v");
    if ((t.tagName === "SELECT" || t.tagName === "INPUT") && t.type !== "button") return;
    if (t.tagName === "A" && t.getAttribute("href") === "#") e.preventDefault();
    if (a === "close") return close();
    if (a === "tab") { ST.tab = v; ST.creq = null; render(); return top(); }
    if (a === "sub") { ST.sub = v; ST.tab = "desk"; render(); return top(); }
    /* find */
    if (a === "fg") { ST.g = v; return render(); }
    if (a === "fc") { ST.comp = v; return render(); }
    if (a === "creq") { ST.creq = id; render(); var f = document.getElementById("cq-p"); if (f) { f.scrollIntoView({ block: "center" }); f.focus(); } return; }
    if (a === "creqx") { ST.creq = null; return render(); }
    if (a === "creqsend") {
      if (!val("cq-p") || !val("cq-m")) return toast("Patient name and your mobile are needed.");
      if (!val("cq-r")) return toast("Blood is issued only against a doctor's requisition and the patient's sample.");
      var r = { id: uid("rq"), code: "BR" + ri(10000, 99999), src: "family", c: ST.creq, from: "Family · " + val("cq-h"), hosp: val("cq-h"), patient: val("cq-p"), age: +val("cq-a") || "", g: ST.g, comp: ST.comp, units: Math.max(1, +val("cq-u") || 1), urg: val("cq-x"), ind: val("cq-i"), mobile: val("cq-m"), t0: Date.now(), st: "Requested", uids: [] };
      DB.reqs.push(r); DB.myReqs.push(r.id); ST.creq = null; save(); render(); return toast("Request sent. Tracking code " + r.code + ". Take the requisition and sample to the blood centre.");
    }
    /* donate */
    if (a === "elig") { ST.ef = { age: num("ef-a") || 0, sex: val("ef-s"), wt: num("ef-w") || 0, hb: num("ef-h") || 0, last: val("ef-l"), first: val("ef-f"), ill: val("ef-i"), tat: val("ef-t"), preg: val("ef-p") }; return render(); }
    if (a === "dreg") { if (!val("dn-n") || !val("dn-m")) return toast("Name and mobile are needed."); var d = { id: "u" + Date.now().toString(36).slice(-5), me: 1, name: val("dn-n"), g: val("dn-g"), sex: val("dn-s"), age: +val("dn-a") || "", mobile: val("dn-m"), district: val("dn-d"), town: val("dn-d"), last: val("dn-l") || null, n: val("dn-l") ? 1 : 0, call: val("dn-c") }; DB.donors.unshift(d); DB.myDonor = d.id; save(); render(); return toast("Thank you for registering as a donor."); }
    if (a === "dcall") { var m = myDonor(); m.call = !m.call; save(); return render(); }
    if (a === "dout") { DB.donors = DB.donors.filter(function (x) { return x.id !== DB.myDonor; }); DB.myDonor = null; save(); return render(); }
    if (a === "sosyes" || a === "sosno") { DB.sos.forEach(function (s) { if (s.id === id) s.donors.forEach(function (x) { if (x.did === DB.myDonor) x.st = a === "sosyes" ? "Coming" : "Declined"; }); }); save(); render(); return toast(a === "sosyes" ? "Thank you! The blood centre has been told you are coming. Eat something and carry an ID." : "Thanks for letting us know."); }
    if (a === "cert") { var c = DB.cols.filter(function (x) { return x.id === id; })[0], md = myDonor(); return printHTML('<div style="font-family:Georgia,serif;text-align:center;padding:50px;border:8px double #9F1239;margin:20px"><div style="font-size:15px;letter-spacing:.2em;color:#9F1239">CERTIFICATE OF APPRECIATION</div><h1 style="margin:16px 0">' + esc(md ? md.name : c.dname) + "</h1><p>donated blood (group <b>" + esc(c.g || (md && md.g) || "") + "</b>) on <b>" + fmt(c.d) + "</b> at " + esc(DB.centres[c.c].name) + ".</p><p>Bag " + esc(c.bag) + "</p><p>Your gift can help up to three patients. Thank you for saving lives.</p><br><p>Medical Officer, " + esc(DB.centres[c.c].name) + "</p></div>"); }
    /* camps */
    if (a === "book") { var me = myDonor(); if (!me) { ST.tab = "donate"; render(); top(); return toast("Register as a donor first — it takes a minute."); } DB.camps.forEach(function (c) { if (c.id === id && c.booked.indexOf(me.id) < 0) { c.booked.push(me.id); c.slots = c.slots || {}; c.slots[me.id] = val("sl-" + id); } }); save(); render(); return toast("Booked. You'll get a reminder a day before."); }
    if (a === "unbook") { DB.camps.forEach(function (c) { if (c.id === id) c.booked = c.booked.filter(function (x) { return x !== DB.myDonor; }); }); save(); return render(); }
    if (a === "campadd") { if (!val("cm-d") || !val("cm-p")) return toast("Date and place are needed."); DB.camps.push({ id: uid("cp"), c: DB.me, date: val("cm-d"), place: val("cm-p"), org: val("cm-o") || "—", target: +val("cm-t") || 50, booked: [], check: {}, done: null }); save(); render(); return toast("Camp added. Donors can book slots now."); }
    if (a === "camprec") {
      var cp = DB.camps.filter(function (x) { return x.id === id; })[0], n = Math.max(0, +val("rc-n-" + id) || 0);
      cp.done = { coll: n, def: +val("rc-d-" + id) || 0 };
      for (var i = 0; i < n; i++) { var dd = pick(DB.donors); DB.cols.push({ id: uid("cl"), bag: bagNo(cp.c), c: cp.c, did: dd.id, dname: dd.name, g: dd.g, bt: Math.random() < 0.8 ? "triple" : "single", vol: 450, d: T(), t: Date.now(), st: "Awaiting tests", src: "Camp: " + cp.place, vt: "Voluntary" }); }
      cp.booked.forEach(function (bid) { var dn = DB.donors.filter(function (x) { return x.id === bid; })[0]; if (dn && dn.me) { dn.last = T(); dn.n++; DB.cols.push({ id: uid("cl"), bag: bagNo(cp.c), c: cp.c, did: dn.id, dname: dn.name, g: dn.g, bt: "triple", vol: 450, d: T(), t: Date.now(), st: "Awaiting tests", src: "Camp: " + cp.place, vt: "Voluntary" }); } });
      logEv(cp.c, "coll", n); save(); render(); return toast(n + " bags recorded and sent to testing.");
    }
    /* hospital */
    if (a === "hin") { DB.hosp = val("hh-n") || val("hh-s"); save(); return render(); }
    if (a === "hout") { DB.hosp = null; save(); return render(); }
    if (a === "hsend") {
      if (!val("hr-p")) return toast("Patient name is needed.");
      if (!val("hr-r")) return toast("Send the labelled sample with the signed form — the centre must cross-match.");
      var hr = { id: uid("rq"), code: "BR" + ri(10000, 99999), src: "hospital", c: val("hr-b"), from: DB.hosp, hosp: DB.hosp, patient: val("hr-p") + (val("hr-w") ? " (IP " + val("hr-w") + ")" : ""), age: +val("hr-a") || "", sex: val("hr-s"), g: val("hr-g"), comp: val("hr-c"), units: Math.max(1, +val("hr-u") || 1), urg: val("hr-x"), ind: val("hr-i"), doc: val("hr-d"), t0: Date.now(), st: "Requested", uids: [] };
      DB.reqs.push(hr); save(); render(); return toast("Requisition " + hr.code + " sent to " + DB.centres[hr.c].name + ".");
    }
    if (a === "txn") { var tr = req(id), re = val("tx-" + id); tr.txn = { t: Date.now(), re: re, note: val("tn-" + id) }; if (re !== "None") DB.hv.push({ rid: id, c: tr.c, hosp: tr.hosp, re: re, t: Date.now() }); save(); render(); return toast(re === "None" ? "Transfusion recorded." : "Reaction reported to the blood centre (haemovigilance)."); }
    /* centre */
    if (a === "bme") { DB.me = id; ST.sub = "ov"; save(); render(); return top(); }
    if (a === "bout") { DB.me = null; save(); return render(); }
    if (a === "creg") { if (!val("rg-n") || !val("rg-l")) return toast("Name and licence number are needed."); var nid = uid("c"), code = val("rg-n").replace(/[^A-Za-z]/g, "").slice(0, 3).toUpperCase() || "NEW"; DB.centres[nid] = { id: nid, name: val("rg-n"), code: code, d: val("rg-d"), type: val("rg-t"), lic: val("rg-l") + " (pending verification)", ph: val("rg-p") || "—", bsu: val("rg-t") === "Blood storage unit" ? "c1" : null, seq: 0 }; DB.hist[nid] = { coll: [0, 0, 0, 0, 0, 0, 0, 0], iss: [0, 0, 0, 0, 0, 0, 0, 0], tti: [0, 0], vol: [0, 0], waste: {} }; DB.me = nid; ST.sub = "ov"; save(); render(); return toast("Centre registered. Start by recording stock through collection or transfers."); }
    if (a === "temp") { DB.temps.push({ c: DB.me, t: Date.now(), fr: num("tp-f"), pl: num("tp-p"), dz: num("tp-z") }); save(); render(); return toast("Reading logged."); }
    if (a === "rstep") { req(id).st = "Sample received"; save(); return render(); }
    if (a === "rrej") { var rj = req(id); rj.st = "Rejected"; rj.reason = val("rj-" + id); save(); render(); return toast("Request returned with reason."); }
    if (a === "rxm") { var rx = req(id), us = alloc(rx.c, rx.g, rx.comp, rx.units); us.forEach(function (u) { u.st = "Reserved"; u.rid = rx.id; }); rx.uids = us.map(function (u) { return u.id; }); rx.st = "Cross-matched & reserved"; if (us.length < rx.units) rx.partial = rx.units - us.length; save(); render(); return toast(us.length + " compatible unit(s) reserved" + (rx.partial ? " — still short by " + rx.partial : "") + "."); }
    if (a === "runres") { var rr = req(id); DB.units.forEach(function (u) { if (u.rid === rr.id && u.st === "Reserved") { u.st = "Available"; u.rid = null; } }); rr.uids = []; rr.st = "Sample received"; save(); return render(); }
    if (a === "rissue") { var ri2 = req(id), iu = DB.units.filter(function (u) { return ri2.uids.indexOf(u.id) >= 0; }); issueUnits(iu, ri2.code); ri2.st = "Issued"; ri2.tIss = Date.now(); logEv(ri2.c, "issue", iu.length); save(); render(); slip(ri2); return toast("Issued " + iu.length + " unit(s)."); }
    if (a === "rsos") {
      var rs = req(id), CC = DB.centres[rs.c], comp = rs.comp === "plt" || rs.comp === "ffp" || rs.comp === "cryo" ? rs.comp : "prbc";
      var el = DB.donors.filter(function (d) { return d.call && donorOk(d) && okGroups(rs.g, comp).indexOf(d.g) >= 0 && (d.district === CC.d || d.me); });
      if (!el.length) return toast("No eligible donors who agreed to alerts. Try another centre.");
      DB.sos.push({ id: uid("sos"), rid: rs.id, c: rs.c, g: rs.g, t: Date.now(), donors: el.map(function (d) { return { did: d.id, st: "Sent" }; }) }); save(); ST.sub = "donors"; render(); top(); return toast("SMS / app alert sent to " + el.length + " donors.");
    }
    if (a === "sosdon") { DB.sos.forEach(function (s) { if (s.id === id) s.donors.forEach(function (x) { if (x.did === v) x.st = "Donated"; }); }); var sd = DB.donors.filter(function (d) { return d.id === v; })[0]; if (sd) { ST.sc = { name: sd.name, mobile: sd.mobile, sex: sd.sex, age: sd.age, g: sd.g, last: sd.last, did: sd.id }; ST.scr = null; ST.sub = "col"; } save(); render(); top(); return toast("Screen the donor before collection."); }
    if (a === "rxf") { var rf = req(id); ST.sub = "xfer"; ST.xfG = rf.g; ST.xfC = rf.comp; ST.xfU = rf.units - alloc(rf.c, rf.g, rf.comp, rf.units).length; var best = centreList().filter(function (x) { return x.id !== rf.c; }).sort(function (x, y) { return availOk(y.id, rf.g, rf.comp) - availOk(x.id, rf.g, rf.comp); })[0]; ST.xfFrom = best && best.id; render(); return top(); }
    if (a === "ccissue") { var cr = ccList()[+id], cu = alloc(DB.me, cr.g, "prbc", cr.units); if (cu.length < cr.units) return toast("Not enough compatible stock."); issueUnits(cu, "Command Centre"); cr.done = true; try { if (typeof blood !== "undefined" && blood[cr.g] != null) blood[cr.g] = Math.max(0, blood[cr.g] - cr.units); lg(C(cr.cid), "Blood bank issued " + cr.units + " unit(s) " + cr.g + " (" + cu.map(function (u) { return u.id; }).join(", ") + ")", "Blood Bank"); } catch (x) {} logEv(DB.me, "issue", cu.length); DB.reqs.push({ id: uid("rq"), code: "CC" + ri(1000, 9999), src: "cc", c: DB.me, from: "Command Centre", hosp: cr.hosp, patient: ccName(cr), g: cr.g, comp: "prbc", units: cr.units, urg: "Today", t0: +cr.d || Date.now(), tIss: Date.now(), st: "Issued", uids: cu.map(function (u) { return u.id; }) }); save(); render(); return toast("Issued and recorded in the citizen's health record."); }
    if (a === "discard") { var du = DB.units.filter(function (u) { return u.id === id; })[0], why = document.getElementById("wd-" + id); du.st = "Discarded"; DB.waste.push({ c: du.c, g: du.g, comp: du.comp, reason: why ? why.value : "Other", d: T(), id: du.id }); save(); render(); return toast("Unit discarded and logged as wastage."); }
    if (a === "sfind") { var q = val("sc-q").replace(/\D/g, ""), fd = DB.donors.filter(function (d) { return q && d.mobile.replace(/\D/g, "").indexOf(q) >= 0; })[0]; if (!fd) return toast("No donor with this mobile — fill in the details to register."); ST.sc = { name: fd.name, mobile: fd.mobile, sex: fd.sex, age: fd.age, g: fd.g, last: fd.last, did: fd.id }; ST.scr = null; render(); return toast("Found " + fd.name + " · " + fd.n + " earlier donation(s)."); }
    if (a === "screen") {
      var f = { name: val("sc-n"), mobile: val("sc-m"), sex: val("sc-s"), age: num("sc-a"), g: val("sc-g"), last: val("sc-l"), wt: num("sc-w"), hb: num("sc-h"), sys: num("sc-bs"), dia: num("sc-bd"), pulse: num("sc-p"), temp: num("sc-t"), ill: val("sc-i"), tat: val("sc-ta"), surg: val("sc-su"), preg: val("sc-pr"), consent: val("sc-c"), did: ST.sc && ST.sc.did };
      if (!f.name || f.age == null || f.wt == null || f.hb == null || f.sys == null || f.dia == null || f.pulse == null) return toast("Fill in name, age, weight, Hb, BP and pulse.");
      if (!f.consent) return toast("Take the donor's signed consent first.");
      ST.sc = f; ST.scr = screen(f); return render();
    }
    if (a === "sdefer" || a === "collect") {
      var s = ST.sc, dn2 = DB.donors.filter(function (x) { return x.id === s.did || (s.mobile && x.mobile === s.mobile); })[0];
      if (!dn2) { dn2 = { id: "d" + Date.now().toString(36).slice(-5), name: s.name, g: s.g, sex: s.sex, age: s.age, mobile: s.mobile || "—", district: DB.centres[DB.me].d, town: "", last: s.last || null, n: 0, call: true, c: DB.me }; DB.donors.unshift(dn2); }
      if (a === "sdefer") { dn2.defer = ST.scr.defer || addDays(3650); dn2.dreason = ST.scr.why.join(", "); ST.sc = null; ST.scr = null; save(); render(); return toast("Deferral saved to the donor record."); }
      var cl = { id: uid("cl"), bag: bagNo(DB.me), c: DB.me, did: dn2.id, dname: dn2.name, g: s.g || dn2.g, bt: val("cl-b"), vol: +val("cl-v"), d: T(), t: Date.now(), st: "Awaiting tests", src: "Walk-in", vt: /Voluntary/.test(val("cl-t")) ? "Voluntary" : "Replacement" };
      DB.cols.push(cl); dn2.last = T(); dn2.n++; dn2.defer = null; logEv(DB.me, "coll", 1); ST.sc = null; ST.scr = null; save(); render(); top(); return toast("Bag " + cl.bag + " collected — now in quarantine for testing.");
    }
    if (a === "tsave") {
      var col = DB.cols.filter(function (x) { return x.id === id; })[0], reactive = TTI.some(function (x) { return val("t" + x[0] + "-" + id) === "Reactive"; });
      col.g = val("tg-" + id); col.ab = val("ta-" + id); col.reactive = reactive;
      var dr = DB.donors.filter(function (x) { return x.id === col.did; })[0]; if (dr && !dr.g) dr.g = col.g;
      if (reactive) { col.st = "Discarded"; BAGS[col.bt].forEach(function (c) { DB.waste.push({ c: col.c, g: col.g, comp: c, reason: "TTI reactive", d: T(), id: col.bag }); }); if (dr) { dr.defer = addDays(3650); dr.dreason = "Confidential — see medical officer"; dr.call = false; } save(); render(); return toast("Reactive — bag discarded. Recall the donor confidentially for counselling."); }
      col.st = "Released";
      BAGS[col.bt].forEach(function (c) { DB.units.push({ id: col.bag + (c === "wb" ? "" : "-" + c.toUpperCase()), bag: col.bag, c: col.c, g: col.g, comp: c, coll: col.d, exp: addDays(life(c), col.d), st: "Available", dn: col.did }); });
      save(); render(); return toast(BAGS[col.bt].map(cname).join(", ") + " added to stock.");
    }
    if (a === "counsel") { DB.cols.forEach(function (x) { if (x.id === id) x.counselled = true; }); save(); return render(); }
    if (a === "xreq") { var from = val("xf-f"); if (!from) return toast("Choose a centre."); DB.xfer.push({ id: uid("tx"), from: from, to: DB.me, g: val("xf-g"), comp: val("xf-c"), units: Math.max(1, +val("xf-u") || 1), st: "Requested", t: Date.now(), uids: [], note: val("xf-n") }); ST.xfU = null; save(); render(); return toast("Request sent to " + DB.centres[from].name + "."); }
    if (a === "xdis") { var x = DB.xfer.filter(function (y) { return y.id === id; })[0], xu = alloc(x.from, x.g, x.comp, x.units); xu.forEach(function (u) { u.st = "Transferred"; u.to = x.to; }); x.uids = xu.map(function (u) { return u.id; }); x.st = "Dispatched"; x.tD = Date.now(); logEv(x.from, "issue", 0); save(); render(); return toast(xu.length + " unit(s) dispatched in a cold box."); }
    if (a === "xdec") { DB.xfer.forEach(function (y) { if (y.id === id) y.st = "Declined"; }); save(); return render(); }
    if (a === "xrec") { var xr = DB.xfer.filter(function (y) { return y.id === id; })[0]; DB.units.filter(function (u) { return xr.uids.indexOf(u.id) >= 0; }).forEach(function (u) { DB.units.push({ id: u.id + "/R", bag: u.bag, c: xr.to, g: u.g, comp: u.comp, coll: u.coll, exp: u.exp, st: "Available", dn: u.dn, from: xr.from }); }); xr.st = "Received"; save(); render(); return toast("Added to your stock."); }
  }
  function onChange(e) {
    var t = e.target, a = t.getAttribute("data-b");
    if (a === "ost") { ST.ostate = t.value; ST.odist = ""; return render(); }
    if (a === "odi") { ST.odist = t.value; return render(); }
    if (a === "if") { ST.inv[t.getAttribute("data-v")] = t.value; return render(); }
    if (a === "dg") { ST.dg = t.value; return render(); }
    if (a === "dok") { ST.dok = t.checked; return render(); }
    if (a === "scope") { ST.scope = t.value; return render(); }
    if (a === "ck") { DB.camps.forEach(function (c) { if (c.id === t.getAttribute("data-id")) c.check[t.getAttribute("data-v")] = t.checked ? 1 : 0; }); save(); return render(); }
    if (t.id === "hr-b" || t.id === "hr-g" || t.id === "hr-c") hrStock();
  }
  function hrStock() { var el = document.getElementById("hr-stock"); if (!el) return; var c = val("hr-b"), g = val("hr-g"), k = val("hr-c"); el.innerHTML = "Compatible " + esc(cname(k).toLowerCase()) + " at this centre now: <b>" + availOk(c, g, k) + "</b>"; }
  function onInput(e) {
    var t = e.target;
    if (t.getAttribute("data-b") === "dq") { ST.dq = t.value; clearTimeout(onInput.tm); onInput.tm = setTimeout(function () { var p = t.selectionStart; render(); var n = document.querySelector('#bk-root [data-b="dq"]'); if (n) { n.focus(); try { n.setSelectionRange(p, p); } catch (x) {} } }, 300); }
  }

  /* ------------------------------ open/close ------------------------------ */
  function open(tab, auto) {
    init(); if (auto && tab === "desk" && !DB.me) { DB.me = "c1"; ST.sub = "ov"; save(); } ST.tab = tab || ST.tab || "find"; if (TABS.every(function (x) { return x[0] !== ST.tab; })) ST.tab = "find"; ST.creq = null;
    var r = root(); [].forEach.call(r.querySelectorAll(".cn-toast"), function (x) { x.remove(); });
    r.classList.add("on"); document.documentElement.style.overflow = "hidden"; render(); top(); setTimeout(hrStock, 0);
  }
  function close() { var r = document.getElementById("bk-root"); if (r) r.classList.remove("on"); document.documentElement.style.overflow = ""; try { if (typeof window.render === "function") window.render(); } catch (e) {} }
  window.openBloodBank = function (t, auto) { open(t, auto); };
  window.openBlood = function (t) { open(t === "bb" ? "desk" : t === "donate" ? "donate" : t); };
  document.addEventListener("keydown", function (e) { var r = document.getElementById("bk-root"); if (e.key === "Escape" && r && r.classList.contains("on")) close(); });

  /* public API used by the hospital module */
  window.BloodBank = {
    open: open,
    groups: GROUPS.slice(),
    components: function () { return COMP.map(function (c) { return [c[0], c[1]]; }); },
    compName: function (c) { return cname(c); },
    centres: function () { if (!DB) init(); return centreList().map(function (C) { return { id: C.id, name: C.name }; }); },
    stock: function (cid, g, comp) { if (!DB) init(); return availOk(cid, g, comp); },
    request: function (o) { if (!DB) init(); var r = { id: uid("rq"), code: "BR" + ri(10000, 99999), src: "hospital", c: o.cid, from: o.from, hosp: o.from, hid: o.hid, patient: o.patient, age: o.age || "", g: o.g, comp: o.comp, units: Math.max(1, +o.units || 1), urg: o.urg || URG[1], ind: o.ind || "", doc: o.doc || "", t0: Date.now(), st: "Requested", uids: [] }; DB.reqs.push(r); save(); return r; },
    requests: function (f) { if (!DB) init(); return DB.reqs.filter(function (r) { return !f || f(r); }).map(function (r) { return { id: r.id, code: r.code, hid: r.hid, hosp: r.hosp, patient: r.patient, g: r.g, comp: r.comp, units: r.units, urg: r.urg, st: r.st, bank: DB.centres[r.c] ? DB.centres[r.c].name : "", uids: r.uids.slice() }; }); }
  };

  /* -------------------------------- styles -------------------------------- */
  var css = document.createElement("style");
  css.textContent = [
    "#bk-root{position:fixed;inset:0;z-index:99998;display:none;background:rgba(15,23,42,.5);backdrop-filter:blur(3px)}#bk-root.on{display:flex;justify-content:center}",
    "#bk-root .bk-top{background:#9F1239!important}#bk-root .cn-hero.bk-hero{background:linear-gradient(135deg,#881337,#E11D48)!important}",
    "#bk-root h2{font-family:'Source Sans 3',system-ui,sans-serif!important;font-weight:700!important;letter-spacing:0!important}#bk-root .cn-hero h2{color:#fff!important;margin:4px 0 6px;font-size:24px}#bk-root .cn-h2{color:#14213D!important;font-size:18px;margin:20px 0 10px}#bk-root .cn-h2.m0{margin:2px 0}",
    "#bk-root input,#bk-root select,#bk-root textarea{border:1px solid #D7E0EC;border-radius:10px;padding:8px 10px;font:14px inherit;font-family:inherit;background:#fff;color:#14213D;max-width:100%}#bk-root input[type=checkbox]{width:auto;padding:0}",
    "#bk-root .cn-btn{display:inline-block;background:#fff!important;color:#111827!important;border:1.5px solid #1F2937!important;box-shadow:0 2px 0 #1F2937!important;border-radius:12px;padding:11px 18px;font:700 14.5px inherit;font-family:inherit;cursor:pointer;text-decoration:none}#bk-root .cn-btn.sm{padding:8px 13px;font-size:13.5px}#bk-root .cn-btn[disabled]{opacity:.45;cursor:not-allowed}",
    "#bk-root .cn-ghost{display:inline-block;background:#fff!important;color:#1F2937!important;border:1px solid #D1D5DB!important;border-radius:10px;padding:8px 12px;font:600 13.5px inherit;font-family:inherit;cursor:pointer;text-decoration:none}#bk-root .cn-ghost.sm{padding:5px 9px;font-size:12.5px}",
    "#bk-root .cn-tabs button.on{color:#111827!important;border-bottom:3px solid #1F2937!important;font-weight:700!important}#bk-root .cn-chip.on{background:#FFF1F2!important;border:2px solid #9F1239!important;color:#881337!important}",
    "#bk-root .cn-chips{display:flex;gap:6px;flex-wrap:wrap}#bk-root .cn-chip{border:1px solid #D7E0EC;background:#fff;border-radius:999px;padding:6px 12px;font:600 13.5px inherit;font-family:inherit;cursor:pointer;color:#14213D}",
    "#bk-root .cn-alert{border-radius:12px;padding:10px 14px;margin:10px 0;font-size:14px;border:1px solid}#bk-root .cn-alert.amber{background:#FFFBEB;border-color:#FCD34D}#bk-root .cn-alert.green{background:#ECFDF5;border-color:#6EE7B7}#bk-root .cn-alert.red{background:#FEF2F2;border-color:#FCA5A5}",
    "#bk-root .cn-checks{display:flex;flex-direction:column;gap:6px;margin:8px 0}#bk-root .cn-chk{display:flex;gap:8px;align-items:flex-start;font-size:13.5px}#bk-root .cn-empty{background:#fff;border:1px dashed #D7E0EC;border-radius:12px;padding:14px;color:#5B6B86;font-size:14px}",
    "#bk-root .cn-toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:#14213D;color:#fff;padding:10px 16px;border-radius:12px;z-index:100001;font-size:14px;max-width:90vw;box-shadow:0 10px 30px rgba(0,0,0,.3)}",
    "#bk-root .bk-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(340px,1fr));gap:10px;margin-top:10px}#bk-root .bk-ic{background:#FFF1F2}",
    ".hs-p1{border-left:5px solid #DC2626!important}#bk-root .bk-form{border-left:4px solid #E11D48!important}",
    "#bk-root .bk-steps{list-style:none;display:flex;gap:4px;padding:0;margin:10px 0 2px;flex-wrap:wrap}#bk-root .bk-steps li{flex:1 1 120px;display:flex;align-items:center;gap:6px;font-size:12.5px;color:#64748B;background:#F8FAFC;border-radius:10px;padding:6px 8px}#bk-root .bk-steps i{font-style:normal;width:22px;height:22px;flex:none;border-radius:50%;display:grid;place-items:center;background:#E2E8F0;font-weight:700;font-size:12px}#bk-root .bk-steps li.done{color:#166534;background:#F0FDF4}#bk-root .bk-steps li.done i{background:#16A34A;color:#fff}#bk-root .bk-steps li.now{color:#881337;background:#FFF1F2;font-weight:700}#bk-root .bk-steps li.now i{background:#E11D48;color:#fff}",
    "#bk-root .bk-sub{margin:12px 0 4px;padding:8px;background:#fff;border:1px solid #E3E9F2;border-radius:14px}#bk-root .bk-cnt{display:inline-grid;place-items:center;min-width:20px;height:20px;padding:0 5px;border-radius:999px;background:#E11D48;color:#fff;font-size:11.5px;margin-left:2px}",
    "#bk-root .bk-grid td,#bk-root .bk-grid th{text-align:center}#bk-root .bk-grid td.z{background:#FEF2F2;color:#B91C1C}#bk-root .bk-grid td.l{background:#FFFBEB;color:#92400E}#bk-root .bk-x{color:#B45309;font-weight:700}#bk-root td.bk-bad{background:#FEF2F2;color:#B91C1C;font-weight:700}#bk-root td.bk-low{background:#FFFBEB}",
    "#bk-root .bk-att{display:flex;flex-direction:column;gap:6px}#bk-root .bk-att button{display:flex;gap:10px;align-items:center;text-align:left;background:#fff;border:1px solid #E3E9F2;border-radius:12px;padding:10px 12px;font:600 14px inherit;font-family:inherit;color:#14213D;cursor:pointer}#bk-root .bk-att button:hover{border-color:#E11D48}#bk-root .bk-att span{font-size:18px}",
    "#bk-root .bk-dcard{display:flex;gap:14px;align-items:center}#bk-root .bk-dg{width:68px;height:68px;flex:none;border-radius:50%;background:#FFE4E6;color:#9F1239;display:grid;place-items:center;font-weight:800;font-size:22px}",
    "#bk-root .bk-alert{border:2px solid #FCA5A5!important;background:#FEF2F2!important}#bk-root .bk-sos b{font-size:16px;color:#991B1B}",
    "#bk-root .bk-reg{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:8px}#bk-root .bk-rg{background:#fff;border:1px solid #E3E9F2;border-radius:12px;padding:10px 12px;display:flex;flex-direction:column;gap:3px}#bk-root .bk-rg b{font-size:14px}#bk-root .bk-rg small{color:#5B6B86}#bk-root .bk-rg a{font-size:13px;font-weight:600;color:#9F1239;text-decoration:none}",
    "#bk-root .bk-two{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px}@media(max-width:820px){#bk-root .bk-two{grid-template-columns:1fr}}",
    "#bk-root .bk-hbars{background:#fff;border:1px solid #E3E9F2;border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:7px}#bk-root .bk-hb{display:grid;grid-template-columns:130px 1fr 40px;gap:8px;align-items:center;font-size:13px}#bk-root .bk-hb div{background:#F1F5F9;border-radius:4px;height:14px;overflow:hidden}#bk-root .bk-hb i{display:block;height:100%;background:#BE123C;border-radius:0 4px 4px 0}#bk-root .bk-hbars.w i{background:#64748B}#bk-root .bk-hb b{text-align:right}",
    "#bk-root .bk-cols{display:flex;gap:6px;align-items:stretch;height:170px;background:#fff;border:1px solid #E3E9F2;border-radius:12px;padding:12px 10px 6px}#bk-root .bk-cols>div{flex:1;display:flex;flex-direction:column;align-items:center;gap:4px}#bk-root .bk-pair{flex:1;width:100%;display:flex;gap:2px;align-items:flex-end;justify-content:center}#bk-root .bk-pair i{display:block;width:40%;max-width:18px;border-radius:4px 4px 0 0}#bk-root i.a{background:#BE123C}#bk-root i.b{background:#94A3B8}#bk-root .bk-cols span{font-size:11px;color:#5B6B86;white-space:nowrap}",
    "#bk-root .bk-leg{display:flex;gap:14px;font-size:12.5px;color:#334155;margin:6px 2px}#bk-root .bk-leg i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:5px}#bk-root .bk-det{margin-top:6px;font-size:13px}#bk-root .bk-det summary{cursor:pointer;color:#9F1239;font-weight:600}",
    "#bk-print{display:none}@media print{html.bk-printing body>*:not(#bk-print){display:none!important}html.bk-printing #bk-print{display:block!important}}"
  ].join("\n");
  document.head.appendChild(css);

  /* ------- launch button on the portal's Blood banks service pages -------- */
  function svcTitle() { try { var s = SV.find(function (x) { return x.k === "blood"; }); return String(svName(s)).replace(/<[^>]*>/g, "").trim(); } catch (e) { return "Blood banks"; } }
  function inject() {
    var title = svcTitle(), hs = document.querySelectorAll("h1,h2,h3");
    for (var i = 0; i < hs.length; i++) {
      var tx = hs[i].textContent.trim();
      if ((tx === title || /^Blood banks$/i.test(tx)) && !hs[i].closest('[id$="-root"]') && hs[i].parentElement && !hs[i].parentElement.querySelector(".bk-launch")) {
        var b = document.createElement("button"); b.className = "cn-launch bk-launch"; b.textContent = "🩸  Open Blood Bank: find blood, donate, camps, hospital & centre desk  →";
        b.addEventListener("click", function (ev) { ev.preventDefault(); ev.stopPropagation(); open("find"); });
        (hs[i].nextElementSibling || hs[i]).insertAdjacentElement("afterend", b);
      }
    }
  }
  var sch = false, mo = new MutationObserver(function () { if (sch) return; sch = true; requestAnimationFrame(function () { sch = false; inject(); }); });
  if (document.body) mo.observe(document.body, { childList: true, subtree: true });
  inject();
})();
