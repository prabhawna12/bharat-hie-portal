/* ============================================================================
   Provider dashboards for all 111 services.
   rolegate.js asks "User or Service provider?" and logs the provider in;
   this file opens that provider's own dashboard (#pc-root).

   Every service has three provider roles:
     op      – the person who does the work (doctor, lab technician, ASHA …)
     admin   – the facility / organisation manager
     officer – district / state monitoring officer (read-only, all facilities)
   Each service maps to an archetype (clinical, diagnostics, store, fleet …)
   which gives the request workflow, the resource register and sample data.
   Pharmacy has its own detailed dashboards in provpharm.js.

   Data is kept per service + provider ID in localStorage until the
   central server is connected.
   ========================================================================== */
(function () {
  "use strict";

  /* ======================= helpers ======================= */
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function get(k, d) { try { var v = JSON.parse(localStorage.getItem(k) || "null"); return v == null ? d : v; } catch (e) { return d; } }
  function put(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { toast("Could not save: browser storage is full.", "err"); } }
  function seedOf(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) { var a = seed >>> 0; return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function pick(r, a) { return a[Math.floor(r() * a.length)]; }
  function int(r, a, b) { return a + Math.floor(r() * (b - a + 1)); }
  var DAY = 864e5;
  function today0() { var d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); }
  function fdt(t) { return t ? new Date(t).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : ""; }
  function fd(t) { return t ? new Date(t).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : ""; }
  function money(n) { return "₹" + Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2, minimumFractionDigits: n % 1 ? 2 : 0 }); }
  var FIRST = ["Asha", "Ravi", "Sunita", "Prakash", "Meera", "Arjun", "Kavita", "Sanjay", "Pooja", "Rahul", "Anita", "Vikas", "Neha", "Ganesh", "Lata", "Imran", "Fatima", "Suresh", "Rekha", "Amol", "Priya", "Dinesh", "Shabana", "Rohit", "Jyoti", "Manoj", "Savita", "Kiran", "Nilesh", "Geeta"];
  var LAST = ["Patil", "Kulkarni", "Shinde", "Pawar", "Joshi", "Deshmukh", "More", "Jadhav", "Sharma", "Gupta", "Khan", "Shaikh", "Yadav", "Singh", "Kale", "Gaikwad", "Chavan", "Rao", "Nair", "Verma"];
  var AREAS = ["Ward 3", "Ward 7", "Ward 12", "Shivaji Nagar", "Station Road", "Market Yard", "Gandhi Chowk", "Nehru Colony", "Ambedkar Nagar", "MIDC", "Old Town", "Ram Nagar", "Laxmi Road", "Camp", "Ganesh Peth"];
  function person(r) { return pick(r, FIRST) + " " + pick(r, LAST); }
  function mob(r) { return String(int(r, 6, 9)) + String(int(r, 100000000, 999999999)); }
  function maskM(m) { return "XXXXXX" + String(m).slice(-4); }

  var toastBox = null;
  function toast(msg, kind) {
    if (!toastBox) { toastBox = document.createElement("div"); toastBox.id = "pc-toast"; toastBox.setAttribute("role", "status"); toastBox.setAttribute("aria-live", "polite"); document.body.appendChild(toastBox); }
    var d = document.createElement("div"); d.className = kind || ""; d.textContent = msg; toastBox.appendChild(d); setTimeout(function () { d.remove(); }, 4500);
  }
  function pill(s) {
    var u = String(s).toUpperCase(), c = "n";
    if (/COMPLET|DELIVER|DONE|CLOSED|ISSUED|PAID|APPROV|DISBURS|PUBLISH|RESOLV|ATTENDED|HANDED|RECEIVED|VERIFIED|ACTIVE|AVAILABLE|ON DUTY|COMPLIANT|ENROLLED|SHIPPED|FULFILLED|ON TRACK|OK$/.test(u)) c = "g";
    if (/REJECT|CANCEL|NO-SHOW|EXPIRED|DENIED|FAILED|OVERDUE|NOTICE|STOCK OUT|BEHIND|BLOCKED|ESCALAT|RETURNED|LOCKED/.test(u)) c = "r";
    if (/PENDING|SENT|BOOKED|NEW|REQUEST|SUBMITTED|ORDERED|PLACED|QUEUED|REPORTED|APPLIED|REGISTERED|LOW|DUE|DRAFT|PREPARED|MAINTENANCE|OFF DUTY|NEAR/.test(u) && c === "n") c = "a";
    return '<span class="pc-pill ' + c + '">' + esc(s) + "</span>";
  }
  function table(cols, rows, empty) {
    if (!rows.length) return '<div class="pc-empty">' + esc(empty || "Nothing here yet.") + "</div>";
    return '<div class="pc-tw"><table class="pc-t"><thead><tr>' + cols.map(function (c) { return '<th class="' + (c.num ? "pc-num" : "") + '">' + esc(c.h) + "</th>"; }).join("") + "</tr></thead><tbody>" +
      rows.map(function (r) { return "<tr>" + cols.map(function (c) { return '<td class="' + (c.num ? "pc-num" : "") + '" data-h="' + esc(c.h) + '">' + (c.html ? c.html(r) : esc(c.v(r))) + "</td>"; }).join("") + "</tr>"; }).join("") + "</tbody></table></div>";
  }
  function stat(l, v, sub) { return '<div class="pc-stat"><span>' + esc(l) + "</span><b>" + esc(v) + "</b>" + (sub ? "<small>" + esc(sub) + "</small>" : "") + "</div>"; }
  function bars(rows, fmt) {
    var max = Math.max.apply(null, [1].concat(rows.map(function (r) { return r[1]; })));
    return '<div class="pc-bars" role="img" aria-label="Bar chart">' + (rows.length ? rows.map(function (r) { return '<div class="pc-bar"><span>' + esc(r[0]) + '</span><div class="tr"><div class="fl" style="width:' + (r[1] / max * 100).toFixed(1) + '%"></div></div><b>' + esc(fmt ? fmt(r[1]) : r[1]) + "</b></div>"; }).join("") : '<div class="pc-empty">No data yet.</div>') + "</div>";
  }
  function card(title, body, extra) { return '<section class="pc-card"><div class="pc-ch"><h3>' + esc(title) + "</h3>" + (extra || "") + "</div>" + body + "</section>"; }
  function csv(name, cols, rows) {
    var q = function (v) { v = String(v == null ? "" : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    var txt = [cols.map(function (c) { return q(c.h); }).join(",")].concat(rows.map(function (r) { return cols.map(function (c) { return q(c.csv ? c.csv(r) : c.v ? c.v(r) : ""); }).join(","); })).join("\n");
    var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["\ufeff" + txt], { type: "text/csv" })); a.download = name + ".csv"; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function modal(html) {
    var m = document.getElementById("pc-modal");
    if (!m) { m = document.createElement("div"); m.id = "pc-modal"; m.setAttribute("role", "dialog"); m.setAttribute("aria-modal", "true"); document.body.appendChild(m); m.addEventListener("click", function (e) { if (e.target === m || (e.target.closest && e.target.closest("[data-pc-close]"))) closeModal(); }); }
    m.innerHTML = '<div class="pc-mbox">' + html + "</div>"; m.classList.add("is-on");
    var f = m.querySelector("input,select,textarea,button"); if (f) setTimeout(function () { var a = document.activeElement; if (a && m.contains(a) && a.matches("input,select,textarea")) return; try { f.focus(); } catch (e) { } }, 30);
    return m;
  }
  function closeModal() { var m = document.getElementById("pc-modal"); if (m) { m.classList.remove("is-on"); m.innerHTML = ""; } }
  function mhead(t) { return '<div class="pc-mh"><h2>' + esc(t) + '</h2><button type="button" class="pc-b s" data-pc-close aria-label="Close">Close</button></div>'; }
  function formVals(f) { var o = {}; [].forEach.call(f.elements, function (el) { if (el.name) o[el.name] = el.type === "checkbox" ? el.checked : String(el.value).trim(); }); return o; }

  /* ======================= styles ======================= */
  var css = document.createElement("style");
  css.textContent = [
    "#pc-root{position:fixed;inset:0;z-index:2147482000;background:#F3F4F6;display:none;color:#1F2937;font-size:15px}",
    "#pc-root.is-on{display:grid;grid-template-columns:250px 1fr}",
    "#pc-root .pc-side{background:#fff;border-right:1px solid #E5E7EB;overflow:auto;padding:16px 12px;display:flex;flex-direction:column;gap:4px}",
    "#pc-root .pc-brand{display:flex;gap:10px;align-items:center;padding:4px 6px 14px;border-bottom:1px solid #F3F4F6;margin-bottom:8px}",
    "#pc-root .pc-brand .ic{width:44px;height:44px;flex:0 0 44px;border-radius:12px;background:#F0FDFA;display:flex;align-items:center;justify-content:center;overflow:hidden}",
    "#pc-root .pc-brand .ic img,#pc-root .pc-brand .ic svg{width:32px;height:32px}",
    "#pc-root .pc-brand b{display:block;font-size:15px;line-height:1.25}#pc-root .pc-brand small{color:#6B7280;font-size:12px}",
    "#pc-root .pc-nav{display:flex;align-items:center;gap:10px;width:100%;text-align:left;font:inherit;font-size:15px;padding:10px 12px;border-radius:10px;border:1px solid transparent!important;background:#fff;color:#374151;cursor:pointer}",
    "#pc-root .pc-nav:hover{background:#F9FAFB}",
    "#pc-root .pc-nav[aria-current=page]{border:1px solid #99F6E4!important;color:#0F766E!important;font-weight:700;background:#F0FDFA!important}",
    "#pc-root .pc-me{margin-top:auto;padding:12px;font-size:13px;color:#4B5563;border-top:1px solid #F3F4F6}",
    "#pc-root .pc-main{display:flex;flex-direction:column;min-width:0;overflow:hidden}",
    "#pc-root .pc-top{display:flex;align-items:center;gap:10px;padding:12px 20px;background:#fff;border-bottom:1px solid #E5E7EB;flex-wrap:wrap}",
    "#pc-root .pc-top h1{font-size:21px!important;margin:0;flex:1;min-width:160px;font-family:inherit!important;color:#111827!important;font-weight:700!important;letter-spacing:0!important;line-height:1.25!important}",
    "#pc-root h3,#pc-root h4,#pc-modal h2,#pc-modal h3,#pc-modal h4{font-family:inherit!important;color:#111827!important;letter-spacing:0!important;font-weight:700!important}",
    "#pc-modal .pc-mh h2{font-size:19px!important;line-height:1.3!important}#pc-root .pc-ch h3,#pc-modal h3{font-size:17px!important}",
    "#pc-root .pc-role{font-size:13px;color:#0F766E;border:1px solid #99F6E4;border-radius:999px;padding:4px 10px;background:#F0FDFA}",
    "#pc-root .pc-view{flex:1;overflow:auto;padding:20px}",
    "#pc-root .pc-b,#pc-modal .pc-b{font:inherit;font-size:14px;font-weight:600;padding:9px 14px;border-radius:10px;border:1px solid #D1D5DB;background:#fff;color:#1F2937;cursor:pointer;white-space:nowrap}",
    "#pc-root .pc-b.p,#pc-modal .pc-b.p{border:2px solid #0F766E!important;color:#0F766E!important}",
    "#pc-root .pc-b.d,#pc-modal .pc-b.d{border:1px solid #FDBA74!important;color:#9A3412!important}",
    "#pc-root .pc-b.s,#pc-modal .pc-b.s{padding:6px 10px;font-size:13px}",
    "#pc-root .pc-b:disabled,#pc-modal .pc-b:disabled{opacity:.45;cursor:not-allowed}",
    "#pc-root .pc-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin-bottom:16px}",
    "#pc-root .pc-stat{background:#fff;border:1px solid #E5E7EB;border-radius:14px;padding:14px 16px;box-shadow:0 1px 2px rgba(0,0,0,.04)}",
    "#pc-root .pc-stat span{display:block;font-size:13px;color:#6B7280}#pc-root .pc-stat b{display:block;font-size:26px;margin-top:4px;color:#111827}#pc-root .pc-stat small{color:#6B7280;font-size:12px}",
    "#pc-root .pc-card{background:#fff;border:1px solid #E5E7EB;border-radius:14px;padding:16px;margin-bottom:16px;box-shadow:0 1px 2px rgba(0,0,0,.04)}",
    "#pc-root .pc-ch{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px}#pc-root .pc-ch h3{margin:0;font-size:17px;flex:1}",
    "#pc-root .pc-g2{display:grid;grid-template-columns:1fr 1fr;gap:16px}@media(max-width:900px){#pc-root .pc-g2{grid-template-columns:1fr}}",
    ".pc-tw{overflow:auto;border:1px solid #E5E7EB;border-radius:12px}",
    ".pc-t{width:100%;border-collapse:collapse;font-size:14px;background:#fff}",
    ".pc-t th{text-align:left;background:#F9FAFB;color:#4B5563;font-weight:600;padding:10px 12px;border-bottom:1px solid #E5E7EB;white-space:nowrap}",
    ".pc-t td{padding:10px 12px;border-bottom:1px solid #F3F4F6;vertical-align:middle}.pc-t tr:last-child td{border-bottom:0}",
    ".pc-t .pc-num{text-align:right;font-variant-numeric:tabular-nums}",
    ".pc-t td .pc-b{margin:2px 4px 2px 0}",
    ".pc-empty{padding:22px;text-align:center;color:#6B7280;background:#F9FAFB;border-radius:12px}",
    ".pc-pill{display:inline-block;font-size:12px;font-weight:700;padding:3px 9px;border-radius:999px;white-space:nowrap;letter-spacing:.02em}",
    ".pc-pill.g{background:#DCFCE7;color:#166534}.pc-pill.a{background:#FEF3C7;color:#92400E}.pc-pill.r{background:#FFE4E6;color:#9F1239}.pc-pill.n{background:#F3F4F6;color:#374151}",
    ".pc-bars{display:flex;flex-direction:column;gap:8px}.pc-bar{display:grid;grid-template-columns:minmax(90px,170px) 1fr 70px;gap:10px;align-items:center;font-size:13px}",
    ".pc-bar .tr{height:12px;background:#F3F4F6;border-radius:6px;overflow:hidden}.pc-bar .fl{height:100%;background:#14B8A6;border-radius:6px}.pc-bar b{text-align:right;font-variant-numeric:tabular-nums}",
    "#pc-root .pc-filters{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px}",
    "#pc-root input,#pc-root select,#pc-root textarea,#pc-modal input,#pc-modal select,#pc-modal textarea{font:inherit;font-size:15px;padding:9px 11px;border:1px solid #D1D5DB;border-radius:10px;background:#fff;color:#111827;box-sizing:border-box}",
    "#pc-modal label{display:block;font-size:14px;font-weight:600;margin:10px 0 4px}#pc-modal label.pc-chk{display:flex;gap:8px;font-weight:400;align-items:flex-start}",
    "#pc-modal .pc-fw{width:100%}#pc-modal .pc-gm{display:grid;grid-template-columns:1fr 1fr;gap:0 12px}@media(max-width:560px){#pc-modal .pc-gm{grid-template-columns:1fr}}",
    ".pc-note{font-size:13px;color:#4B5563;background:#F9FAFB;border:1px solid #E5E7EB;border-radius:10px;padding:10px 12px;margin-bottom:14px;line-height:1.5}",
    ".pc-warn{font-size:14px;color:#92400E;background:#FFFBEB;border:1px solid #FDE68A;border-radius:10px;padding:10px 12px;margin-bottom:14px}",
    "#pc-modal{position:fixed;inset:0;z-index:2147483100;background:rgba(17,24,39,.5);display:none;align-items:center;justify-content:center;padding:16px}#pc-modal.is-on{display:flex}",
    "#pc-modal .pc-mbox{background:#fff;border-radius:16px;padding:20px;width:100%;max-width:860px;max-height:calc(100vh - 32px);overflow:auto;color:#1F2937}",
    "#pc-modal .pc-mh{display:flex;align-items:center;gap:10px;margin-bottom:12px}#pc-modal .pc-mh h2{margin:0;font-size:19px;flex:1}",
    "#pc-modal .pc-acts{display:flex;gap:8px;flex-wrap:wrap;margin-top:16px}",
    ".pc-steps{display:flex;gap:4px;flex-wrap:wrap;margin:6px 0 14px}.pc-steps span{flex:1 1 90px;text-align:center;font-size:12px;font-weight:600;padding:7px 4px;border-radius:8px;background:#F3F4F6;color:#6B7280}.pc-steps span.is-on{background:#CCFBF1;color:#115E59}.pc-steps span.x{background:#FFE4E6;color:#9F1239}",
    ".pc-tl{list-style:none;margin:0;padding:0 0 0 14px;border-left:2px solid #E5E7EB}.pc-tl li{margin:0 0 10px;font-size:14px;position:relative}.pc-tl li:before{content:'';position:absolute;left:-20px;top:5px;width:10px;height:10px;border-radius:50%;background:#14B8A6}",
    ".pc-tl small{color:#6B7280}",
    "#pc-toast{position:fixed;right:16px;bottom:16px;z-index:2147483300;display:flex;flex-direction:column;gap:8px;max-width:360px}",
    "#pc-toast div{background:#111827;color:#fff;padding:11px 14px;border-radius:10px;font-size:14px;box-shadow:0 8px 20px rgba(0,0,0,.2)}#pc-toast .err{background:#7F1D1D}#pc-toast .ok{background:#115E59}",
    "@media(max-width:820px){#pc-root.is-on{grid-template-columns:1fr;grid-template-rows:auto 1fr}#pc-root .pc-side{flex-direction:row;overflow-x:auto;padding:8px;border-right:0;border-bottom:1px solid #E5E7EB;gap:6px}",
    "#pc-root .pc-brand,#pc-root .pc-me{display:none}#pc-root .pc-nav{width:auto;white-space:nowrap;padding:8px 12px;border:1px solid #E5E7EB!important}#pc-root .pc-view{padding:12px}#pc-root .pc-top{padding:10px 12px}#pc-root .pc-top h1{font-size:17px}",
    ".pc-t thead{display:none}.pc-t tr{display:block;border-bottom:1px solid #E5E7EB;padding:6px 0}.pc-t td{display:flex;justify-content:space-between;gap:10px;border:0;padding:5px 12px;text-align:right}.pc-t td:before{content:attr(data-h);font-weight:600;color:#6B7280;text-align:left}.pc-bar{grid-template-columns:90px 1fr 56px}}",
    "@media print{body>*:not(#pc-modal){display:none!important}#pc-modal{position:static;background:none;display:block!important}#pc-modal .pc-mbox{max-height:none;box-shadow:none}#pc-modal .pc-acts,#pc-modal [data-pc-close]{display:none!important}}"
  ].join("");
  document.head.appendChild(css);

  /* ======================= archetypes ======================= */
  var A = {
    clinical: { noun: "Appointment", pre: "APT", flow: ["BOOKED", "CHECKED IN", "IN CONSULTATION", "COMPLETED"], stop: ["CANCELLED", "NO-SHOW"], fac: "Clinic", amt: [150, 900],
      items: ["General OPD", "Fever / cough", "Diabetes review", "BP check-up", "Follow-up visit", "Child health check", "Women's health", "Skin problem"],
      roles: [["Doctor", "HPR ID (doctor)", "🩺"], ["Facility admin", "HFR facility ID", "🏥"], ["District health officer", "Employee ID", "🏛️"]],
      res: { name: "Doctors & slots", cols: [["Doctor", "a"], ["Speciality", "b"], ["Slots today", "c", 1], ["Booked", "d", 1], ["Status", "e"]],
        seed: function (r) { var sp = ["General medicine", "Paediatrics", "Gynaecology", "Orthopaedics", "ENT", "Dermatology"]; return [0, 1, 2, 3, 4].map(function (i) { var s = int(r, 12, 30); return { a: "Dr. " + person(r), b: sp[i % sp.length], c: s, d: int(r, 3, s), e: pick(r, ["On duty", "On duty", "On duty", "Off duty"]) }; }); } },
      staff: ["Doctor", "Nurse", "Receptionist", "Pharmacist"] },
    diag: { noun: "Test order", pre: "LAB", flow: ["ORDERED", "SAMPLE COLLECTED", "PROCESSING", "REPORT READY", "DELIVERED"], stop: ["CANCELLED", "SAMPLE REJECTED"], fac: "Lab", amt: [120, 2400],
      items: ["Complete blood count", "HbA1c", "Lipid profile", "Thyroid profile", "Liver function test", "Kidney function test", "Urine routine", "Vitamin D"],
      roles: [["Lab technician", "Lab staff ID / HPR ID", "🧪"], ["Lab admin / pathologist", "HFR lab ID", "🔬"], ["District health officer", "Employee ID", "🏛️"]],
      res: { name: "Test catalogue", cols: [["Test", "a"], ["Sample", "b"], ["Report time (hrs)", "c", 1], ["Price (₹)", "d", 1], ["Done today", "e", 1]],
        seed: function (r, it) { return it.slice(0, 7).map(function (n) { return { a: n, b: pick(r, ["Blood", "Blood", "Urine", "Swab", "Image"]), c: pick(r, [4, 6, 12, 24, 48]), d: int(r, 15, 240) * 10, e: int(r, 2, 40) }; }); } },
      staff: ["Lab technician", "Phlebotomist", "Pathologist", "Front desk"] },
    store: { noun: "Order", pre: "ORD", flow: ["PLACED", "PACKED", "OUT FOR DELIVERY", "DELIVERED"], stop: ["CANCELLED", "RETURNED"], fac: "Store", amt: [90, 3200],
      items: ["Monthly diabetes kit", "BP medicines refill", "Paediatric syrup pack", "ORS + zinc pack", "Vitamin supplements", "First-aid kit"],
      roles: [["Store staff", "Staff ID", "📦"], ["Store manager", "Licence / GSTIN", "🗂️"], ["District drug officer", "Employee ID", "🏛️"]],
      res: { name: "Inventory", cols: [["Item", "a"], ["Batch", "b"], ["Expiry", "c"], ["Stock", "d", 1], ["Reorder at", "e", 1]],
        seed: function (r, it) { return it.slice(0, 7).map(function (n) { return { a: n, b: "B" + int(r, 1000, 9999), c: fd(today0() + int(r, -10, 600) * DAY), d: int(r, 0, 400), e: int(r, 20, 80) }; }); } },
      staff: ["Packer", "Delivery partner", "Store keeper"] },
    fleet: { noun: "Trip", pre: "TRP", flow: ["CALL RECEIVED", "VEHICLE ASSIGNED", "AT SCENE", "HANDED OVER"], stop: ["CANCELLED"], fac: "Base", amt: [0, 0],
      items: ["Road accident", "Pregnancy / delivery", "Chest pain", "Breathing difficulty", "Fall / injury", "Unconscious person", "Inter-facility transfer"],
      roles: [["Dispatcher", "Staff ID", "📞"], ["Crew (EMT / driver)", "Crew ID", "🚑"], ["District manager", "Employee ID", "🏛️"]],
      res: { name: "Fleet", cols: [["Vehicle", "a"], ["Type", "b"], ["Status", "c"], ["Crew", "d"], ["Location", "e"]],
        seed: function (r) { return [0, 1, 2, 3, 4, 5].map(function () { return { a: "MH-12-" + pick(r, ["AB", "CD", "EF", "GH"]) + "-" + int(r, 1000, 9999), b: pick(r, ["ALS", "BLS", "BLS", "Patient transport"]), c: pick(r, ["Available", "Available", "On trip", "Maintenance"]), d: person(r), e: pick(r, AREAS) }; }); } },
      staff: ["Dispatcher", "EMT", "Driver", "Supervisor"] },
    blood: { noun: "Blood request", pre: "BLD", flow: ["REQUESTED", "CROSS-MATCHED", "ISSUED"], stop: ["CANCELLED", "NOT AVAILABLE"], fac: "Blood bank", amt: [0, 1550],
      items: ["O+ · 2 units", "B+ · 1 unit", "A+ · 2 units", "AB+ · 1 unit", "O− · 1 unit", "Platelets · 4 units", "Plasma · 2 units"],
      roles: [["Blood bank technician", "Staff ID", "🩸"], ["Blood bank medical officer", "Licence number", "🗂️"], ["District transfusion officer", "Employee ID", "🏛️"]],
      res: { name: "Blood stock", cols: [["Group", "a"], ["Units in stock", "b", 1], ["Expiring in 7 days", "c", 1], ["Status", "d"]],
        seed: function (r) { return ["A+", "A−", "B+", "B−", "O+", "O−", "AB+", "AB−"].map(function (g) { var u = int(r, 0, 60); return { a: g, b: u, c: int(r, 0, Math.min(6, u)), d: u < 5 ? "LOW" : "OK" }; }); } },
      staff: ["Technician", "Medical officer", "Counsellor"] },
    field: { noun: "Visit", pre: "VST", flow: ["REQUESTED", "ASSIGNED", "ON THE WAY", "VISIT DONE"], stop: ["CANCELLED", "NOT AT HOME"], fac: "Agency", amt: [0, 0],
      items: ["Home BP & sugar check", "Pregnant woman check-up", "Newborn visit", "Elderly care visit", "Vaccination due", "TB medicine follow-up", "Wound dressing"],
      roles: [["Field health worker", "Worker ID", "🧑‍⚕️"], ["Supervisor", "Agency / facility ID", "🗂️"], ["Block / district officer", "Employee ID", "🏛️"]],
      res: { name: "Staff roster", cols: [["Worker", "a"], ["Area", "b"], ["Visits today", "c", 1], ["Done", "d", 1], ["Status", "e"]],
        seed: function (r) { return [0, 1, 2, 3, 4, 5].map(function () { var v = int(r, 3, 12); return { a: person(r), b: pick(r, AREAS), c: v, d: int(r, 0, v), e: pick(r, ["On duty", "On duty", "On duty", "Off duty"]) }; }); } },
      staff: ["Field worker", "Nurse", "Supervisor"] },
    prog: { noun: "Case report", pre: "CAS", flow: ["REPORTED", "VERIFIED", "ACTION TAKEN", "CLOSED"], stop: ["NOT A CASE"], fac: "Block", amt: [0, 0],
      items: ["New case notified", "Follow-up due", "Treatment started", "Lab confirmation", "Outbreak alert", "Screening camp report"],
      roles: [["Field / block officer", "Employee ID", "📋"], ["District programme officer", "Employee ID", "🗂️"], ["State nodal officer", "Employee ID", "🏛️"]],
      res: { name: "Targets vs achievement", cols: [["Indicator", "a"], ["Annual target", "b", 1], ["Achieved", "c", 1], ["% done", "d", 1], ["Status", "e"]],
        seed: function (r, it) { return ["People screened", "Cases put on treatment", "Treatment completed", "Awareness sessions", "Staff trained"].map(function (n) { var t = int(r, 50, 5000), a = int(r, Math.floor(t * .3), t); var p = Math.round(a / t * 100); return { a: n, b: t, c: a, d: p, e: p >= 75 ? "On track" : "Behind" }; }); } },
      staff: ["Field officer", "Data entry operator", "Supervisor"] },
    scheme: { noun: "Application", pre: "APP", flow: ["SUBMITTED", "DOCUMENTS VERIFIED", "APPROVED", "DISBURSED"], stop: ["REJECTED"], fac: "Desk", amt: [2000, 150000],
      items: ["New enrolment", "Claim for treatment", "Benefit renewal", "Subsidy request", "Grievance"],
      roles: [["Desk officer", "Employee ID", "🧾"], ["Approving officer", "Employee ID", "✅"], ["District coordinator", "Employee ID", "🏛️"]],
      res: { name: "Budget heads", cols: [["Head", "a"], ["Sanctioned (₹ lakh)", "b", 1], ["Released (₹ lakh)", "c", 1], ["Used (₹ lakh)", "d", 1]],
        seed: function (r) { return ["Treatment claims", "Enrolment drives", "Awareness", "Administration"].map(function (n) { var s = int(r, 20, 500), rl = int(r, Math.floor(s * .4), s); return { a: n, b: s, c: rl, d: int(r, Math.floor(rl * .3), rl) }; }); } },
      staff: ["Desk officer", "Verifier", "Accountant"] },
    registry: { noun: "Request", pre: "REQ", flow: ["RECEIVED", "VERIFIED", "APPROVED", "PUBLISHED"], stop: ["REJECTED"], fac: "Office", amt: [0, 0],
      items: ["New registration", "Record correction", "Record linking", "Data access request", "Verification request"],
      roles: [["Operator", "Employee ID", "🖥️"], ["Registry admin", "Employee ID", "🗂️"], ["State nodal officer", "Employee ID", "🏛️"]],
      res: { name: "Connected systems", cols: [["System", "a"], ["Records today", "b", 1], ["Last sync", "c"], ["Status", "d"]],
        seed: function (r) { return ["HMIS", "ABDM gateway", "e-Hospital", "RCH portal", "Ni-kshay", "State EHR"].map(function (n) { return { a: n, b: int(r, 40, 9000), c: int(r, 1, 50) + " min ago", d: pick(r, ["OK", "OK", "OK", "Delayed"]) }; }); } },
      staff: ["Operator", "Verifier", "Admin"] },
    edu: { noun: "Enrolment", pre: "ENR", flow: ["APPLIED", "SHORTLISTED", "ENROLLED", "COMPLETED"], stop: ["REJECTED", "DROPPED"], fac: "Institute", amt: [0, 4500],
      items: ["Basic course", "Advanced course", "Certificate programme", "Workshop", "Refresher training"],
      roles: [["Trainer / teacher", "Staff ID", "🎓"], ["Institute admin", "Institute code", "🏫"], ["District officer", "Employee ID", "🏛️"]],
      res: { name: "Courses & batches", cols: [["Course", "a"], ["Seats", "b", 1], ["Enrolled", "c", 1], ["Starts", "d"]],
        seed: function (r, it) { return it.slice(0, 6).map(function (n) { var s = int(r, 20, 120); return { a: n, b: s, c: int(r, 0, s), d: fd(today0() + int(r, -20, 60) * DAY) }; }); } },
      staff: ["Trainer", "Coordinator", "Admin"] },
    shop: { noun: "Order", pre: "ODR", flow: ["PLACED", "PACKED", "SHIPPED", "DELIVERED"], stop: ["CANCELLED", "RETURNED"], fac: "Store", amt: [99, 4999],
      items: ["Health supplement pack", "Grocery basket", "Fitness band", "Organic staples", "Baby care kit", "Personal care combo"],
      roles: [["Seller", "Seller ID / GSTIN", "🛍️"], ["Store manager", "Store ID", "🗂️"], ["Platform admin", "Employee ID", "🏛️"]],
      res: { name: "Products", cols: [["Product", "a"], ["Price (₹)", "b", 1], ["Stock", "c", 1], ["Status", "d"]],
        seed: function (r, it) { return it.slice(0, 7).map(function (n) { var s = int(r, 0, 300); return { a: n, b: int(r, 9, 499) * 10, c: s, d: s < 10 ? "LOW" : "ACTIVE" }; }); } },
      staff: ["Packer", "Customer support", "Manager"] },
    comm: { noun: "Registration", pre: "REG", flow: ["REGISTERED", "CONFIRMED", "ATTENDED"], stop: ["CANCELLED"], fac: "Centre", amt: [0, 500],
      items: ["Weekly session", "Health camp", "Awareness programme", "Volunteer sign-up", "Special event"],
      roles: [["Coordinator", "Member ID", "🤝"], ["Organisation admin", "Registration number", "🗂️"], ["District officer", "Employee ID", "🏛️"]],
      res: { name: "Events & sessions", cols: [["Event", "a"], ["Date", "b"], ["Capacity", "c", 1], ["Registered", "d", 1]],
        seed: function (r, it) { return it.slice(0, 6).map(function (n) { var c = int(r, 20, 300); return { a: n, b: fd(today0() + int(r, -5, 30) * DAY), c: c, d: int(r, 0, c) }; }); } },
      staff: ["Coordinator", "Volunteer", "Admin"] },
    insp: { noun: "Inspection", pre: "INS", flow: ["SCHEDULED", "INSPECTED", "REPORT FILED", "COMPLIANT"], stop: ["NOTICE ISSUED"], fac: "Zone", amt: [0, 0],
      items: ["Routine inspection", "Complaint follow-up", "Licence renewal check", "Sample collection", "Re-inspection"],
      roles: [["Inspector", "Employee ID", "🔍"], ["Unit manager", "Licence number", "🗂️"], ["District officer", "Employee ID", "🏛️"]],
      res: { name: "Premises register", cols: [["Premises", "a"], ["Last inspection", "b"], ["Grade", "c"], ["Next due", "d"]],
        seed: function (r) { return [0, 1, 2, 3, 4, 5].map(function () { return { a: pick(r, AREAS) + " unit " + int(r, 1, 40), b: fd(today0() - int(r, 10, 300) * DAY), c: pick(r, ["A", "A", "B", "C"]), d: fd(today0() + int(r, -15, 120) * DAY) }; }); } },
      staff: ["Inspector", "Sampler", "Clerk"] },
    call: { noun: "Call ticket", pre: "TKT", flow: ["QUEUED", "CALLED", "RESOLVED"], stop: ["ESCALATED", "NOT REACHABLE"], fac: "Centre", amt: [0, 0],
      items: ["High BP follow-up", "Missed vaccination", "TB medicine reminder", "Pregnancy follow-up", "Health query", "Complaint"],
      roles: [["Call agent", "Agent ID", "🎧"], ["Team leader", "Employee ID", "🗂️"], ["Programme officer", "Employee ID", "🏛️"]],
      res: { name: "Agents", cols: [["Agent", "a"], ["Calls today", "b", 1], ["Avg time (min)", "c", 1], ["Status", "d"]],
        seed: function (r) { return [0, 1, 2, 3, 4, 5].map(function () { return { a: person(r), b: int(r, 10, 80), c: int(r, 2, 9), d: pick(r, ["On duty", "On duty", "On break", "Off duty"]) }; }); } },
      staff: ["Agent", "Team leader", "Quality analyst"] }
  };

  /* service -> [archetype, {roles:[op,admin,officer labels], ids, items, noun, fac, flow}] */
  function R(a, b, c) { return [a, b, c]; }
  var S = {
    phc: ["clinical", { roles: R("Medical officer", "PHC in-charge", "District health officer"), fac: "PHC" }],
    consult: ["clinical", { roles: R("Tele-doctor", "Telemedicine hub admin", "District health officer"), noun: "Tele-consultation", items: ["Video consultation", "Phone consultation", "Specialist referral", "Follow-up call", "Second opinion"], fac: "Hub" }],
    clinic: ["clinical", { roles: R("Doctor / GP", "Clinic owner", "District health officer") }],
    doctors: ["clinical", { roles: R("Doctor", "Practice manager", "District health officer"), fac: "Practice" }],
    govhosp: ["clinical", { roles: R("Doctor", "Medical superintendent", "Civil surgeon"), fac: "Hospital" }],
    pvthosp: ["clinical", { roles: R("Doctor", "Hospital admin", "District health officer"), fac: "Hospital" }],
    specialty: ["clinical", { roles: R("Specialist", "Centre manager", "District health officer"), items: ["Dialysis session", "Chemotherapy cycle", "TB DOTS review", "Cardiac review", "Cancer screening"], fac: "Centre" }],
    dental: ["clinical", { roles: R("Dentist", "Clinic owner", "District oral health officer"), items: ["Tooth pain", "Cleaning / scaling", "Filling", "Root canal review", "Child dental check", "Braces review"] }],
    mental: ["clinical", { roles: R("Counsellor / psychiatrist", "Centre admin", "District mental health officer"), noun: "Session", items: ["Counselling session", "Follow-up session", "Family session", "Tele-counselling"], fac: "Centre" }],
    ayush: ["clinical", { roles: R("AYUSH practitioner", "Facility admin", "District AYUSH officer"), items: ["Ayurveda consultation", "Homoeopathy consultation", "Panchakarma session", "Unani consultation", "Yoga therapy"], fac: "Centre" }],
    physio: ["clinical", { roles: R("Physiotherapist", "Centre admin", "District health officer"), noun: "Session", items: ["Back pain therapy", "Post-stroke rehab", "Knee rehab", "Sports injury", "Post-surgery rehab"], fac: "Centre" }],
    billing: ["clinical", { roles: R("Billing executive", "Billing manager", "District health officer"), noun: "Admission", flow: ["REGISTERED", "ADMITTED", "BILLED", "DISCHARGED"], stop: ["CANCELLED"], items: ["General ward admission", "ICU admission", "Day-care procedure", "PM-JAY admission", "Maternity admission"], amt: [2000, 85000], fac: "Hospital" }],
    pet: ["clinical", { roles: R("Veterinary doctor", "Pet clinic owner", "District animal husbandry officer"), items: ["Pet vaccination", "Deworming", "Skin problem", "Injury", "Sterilisation", "General check-up"], fac: "Pet clinic" }],
    lab: ["diag", { roles: R("Lab technician", "Lab admin / pathologist", "District health officer") }],
    radio: ["diag", { roles: R("Radiographer", "Radiologist / centre admin", "District health officer"), noun: "Scan", flow: ["BOOKED", "SCAN DONE", "REPORTING", "REPORT READY", "DELIVERED"], items: ["X-ray chest", "Ultrasound abdomen", "CT head", "MRI knee", "Mammography", "Echo"], fac: "Imaging centre" }],
    genetic: ["diag", { roles: R("Lab scientist", "Lab director", "State health officer"), items: ["Carrier screening", "Newborn genetic screen", "Immune profile", "Sickle cell test", "Thalassaemia test"] }],
    stemcell: ["diag", { roles: R("Lab scientist", "Lab director", "State health officer"), noun: "Sample", items: ["Cord blood banking", "HLA typing", "Stem cell processing", "Sample storage renewal"] }],
    amr: ["diag", { roles: R("Microbiologist", "Lab in-charge", "State AMR nodal officer"), noun: "Culture test", items: ["Blood culture & sensitivity", "Urine culture & sensitivity", "Wound swab culture", "Sputum culture"] }],
    meddel: ["store", { roles: R("Delivery partner", "Store manager", "District drug officer"), items: ["Prescription medicines", "Chronic refill", "OTC order", "Baby care", "Diabetes supplies"] }],
    supply: ["store", { roles: R("Store keeper", "Warehouse manager", "District drug officer"), noun: "Indent", flow: ["INDENT RAISED", "APPROVED", "DISPATCHED", "RECEIVED"], stop: ["REJECTED"], items: ["PHC monthly indent", "CHC emergency indent", "Vaccine indent", "Lab reagents", "Surgical consumables"], fac: "Warehouse", amt: [0, 0] }],
    nutra: ["store", { roles: R("Supplier", "Supplier admin", "Food safety officer"), items: ["Protein supplement", "Multivitamin", "Herbal supplement", "Omega-3", "Child nutrition"], fac: "Supplier" }],
    pashu: ["store", { roles: R("Pashu Aushadhi pharmacist", "Kendra owner", "District animal husbandry officer"), items: ["Deworming tablets", "Mineral mixture", "Wound spray", "Calcium supplement", "Antiseptic"], fac: "Kendra" }],
    amb: ["fleet", { roles: R("Dispatcher", "Crew (EMT / driver)", "District 108 manager") }],
    cc: ["fleet", { roles: R("Command centre operator", "Shift supervisor", "District collector office"), noun: "Incident", flow: ["REPORTED", "TEAM ASSIGNED", "ON SITE", "RESOLVED"], items: ["Hospital bed request", "Oxygen shortage", "Outbreak alert", "Mass casualty", "Disaster alert"], fac: "Command centre" }],
    mvu: ["fleet", { roles: R("Veterinary doctor (MVU)", "1962 call agent", "District animal husbandry officer"), noun: "Animal call", items: ["Cow not eating", "Calving difficulty", "Injury", "Fever", "Lumpy skin suspect", "Vaccination"], fac: "MVU base" }],
    schoolbus: ["fleet", { roles: R("Transport manager", "Bus attendant", "School admin"), noun: "Trip", flow: ["TRIP STARTED", "PICK-UPS DONE", "REACHED SCHOOL", "DROP DONE"], stop: ["DELAYED"], items: ["Morning route 1", "Morning route 2", "Afternoon route 1", "Afternoon route 2", "Picnic trip"], fac: "School" }],
    blood: ["blood", {}],
    asha: ["field", { roles: R("ASHA worker", "ANM / supervisor", "Block medical officer"), fac: "Sub-centre" }],
    doorcheck: ["field", { roles: R("Field health worker", "Agency supervisor", "District health officer"), items: ["Home BP & sugar check", "Full body check-up", "Senior citizen check", "Sample collection", "ECG at home"] }],
    homecare: ["field", { roles: R("Home nurse / caregiver", "Agency admin", "District health officer"), items: ["Elderly care visit", "Palliative care", "Wound dressing", "Bed-sore care", "Physiotherapy at home"] }],
    dignurse: ["field", { roles: R("Tele-nurse", "Nurse supervisor", "District health officer"), noun: "Nurse call", flow: ["REQUESTED", "NURSE ASSIGNED", "ON CALL", "ADVICE GIVEN"], items: ["Fever advice", "Medicine reminder help", "Post-discharge check", "Wound care advice", "Diet query"], fac: "Nurse desk" }],
    device: ["field", { roles: R("Monitoring nurse", "Monitoring centre admin", "District health officer"), noun: "Device alert", flow: ["ALERT", "REVIEWED", "PATIENT CALLED", "CLOSED"], items: ["High BP reading", "High sugar reading", "Low SpO₂", "Device offline", "Missed reading"], fac: "Monitoring centre" }],
    matru: ["field", { roles: R("ASHA / ANM", "Medical officer", "District RCH officer"), items: ["ANC check-up", "Iron-folic follow-up", "Delivery planning", "Newborn visit", "Postnatal visit", "Child growth check"], fac: "Sub-centre" }],
    immun: ["field", { roles: R("Vaccinator (ANM)", "Cold-chain officer", "District immunisation officer"), noun: "Vaccination", items: ["BCG", "Pentavalent dose", "MR vaccine", "DPT booster", "Td (pregnant woman)", "Missed dose"], fac: "Session site" }],
    polio: ["field", { roles: R("Vaccinator team", "Supervisor", "District immunisation officer"), noun: "Booth / house visit", items: ["Booth day", "House-to-house round", "Transit team", "Missed child follow-up"], fac: "Booth" }],
    bpo: ["call", {}],
    scheme: ["scheme", { roles: R("Arogya Mitra (desk)", "Approving officer", "District scheme coordinator"), items: ["PM-JAY card", "Pre-authorisation", "Claim submission", "MJPJAY enrolment", "Grievance"] }],
    hcoin: ["scheme", { roles: R("Loan officer", "Branch manager", "Compliance officer"), noun: "Loan application", flow: ["SUBMITTED", "KYC VERIFIED", "SANCTIONED", "DISBURSED"], items: ["Surgery loan", "Maternity loan", "Medicine EMI", "Health Coin redemption"], fac: "Branch" }],
    crowd: ["scheme", { roles: R("Campaign manager", "NGO admin", "Platform compliance officer"), noun: "Campaign", flow: ["SUBMITTED", "VERIFIED", "LIVE", "FUNDS RELEASED"], items: ["Heart surgery fund", "Cancer treatment", "Child surgery", "Transplant support"], fac: "NGO" }],
    organ: ["scheme", { roles: R("Transplant coordinator", "Hospital transplant committee", "SOTTO officer"), noun: "Case", flow: ["PLEDGE / REQUEST", "VERIFIED", "MATCHED", "TRANSPLANT DONE"], stop: ["NOT ELIGIBLE"], items: ["Kidney recipient", "Liver recipient", "Donor pledge", "Cornea pledge", "Post-transplant follow-up"], fac: "Hospital", amt: [0, 0] }],
    ahidf: ["scheme", { roles: R("Field officer", "Approving officer", "District animal husbandry officer"), items: ["Dairy plant loan", "Feed plant loan", "Meat processing unit", "Breed farm"] }],
    nlm: ["scheme", { roles: R("Field officer", "Approving officer", "District animal husbandry officer"), items: ["Goat farm subsidy", "Poultry unit", "Fodder development", "Insurance for livestock"] }],
    sdcfpo: ["scheme", { roles: R("Cooperative secretary", "Cooperative chairman", "District dairy officer"), noun: "Member request", items: ["New membership", "Milk payment issue", "Working capital loan", "Equipment request"], fac: "Cooperative" }],
    gokul: ["scheme", { roles: R("AI technician", "Approving officer", "District animal husbandry officer"), noun: "Service request", items: ["Artificial insemination", "Sex-sorted semen", "Breed improvement", "Calf registration"] }],
    npdd: ["scheme", { roles: R("Dairy extension officer", "Approving officer", "District dairy officer"), items: ["Chilling unit", "Milk testing kit", "Dairy training", "Cold chain support"] }],
    abha: ["registry", { roles: R("ABHA enrolment operator", "Facility admin", "State digital health officer"), noun: "ABHA request", items: ["New ABHA creation", "ABHA–mobile link", "KYC update", "Record linking", "ABHA address change"] }],
    phr: ["registry", { roles: R("Support agent", "App admin", "State digital health officer"), noun: "Support ticket", items: ["Record not showing", "Consent help", "Login issue", "Data correction"] }],
    mpi: ["registry", { roles: R("Data steward", "MPI admin", "State digital health officer"), noun: "Match review", items: ["Possible duplicate", "Merge request", "Unmerge request", "Identity correction"] }],
    hfr: ["registry", { roles: R("Registry operator", "Registry admin", "State nodal officer"), noun: "Facility application", items: ["New facility", "Facility update", "Service addition", "Closure request"] }],
    hpr: ["registry", { roles: R("Registry operator", "Council verifier", "State nodal officer"), noun: "Professional application", items: ["New doctor", "New nurse", "Pharmacist registration", "Licence renewal", "Qualification update"] }],
    term: ["registry", { roles: R("Terminology editor", "Terminology admin", "State nodal officer"), noun: "Code request", items: ["New SNOMED mapping", "ICD-10 correction", "LOINC mapping", "Local term"] }],
    census: ["registry", { roles: R("Data operator", "Data admin", "State statistical officer"), noun: "Data update", items: ["Village population update", "Household survey batch", "Age-sex data", "Migration data"] }],
    shr: ["registry", { roles: R("Integration operator", "SHR admin", "State digital health officer"), noun: "Record exchange", items: ["Discharge summary push", "Lab report push", "Consent artefact", "Record pull request"] }],
    engine: ["registry", { roles: R("Integration engineer", "Platform admin", "State digital health officer"), noun: "Integration job", items: ["New system onboarding", "API key request", "Mapping change", "Error investigation"] }],
    analytics: ["registry", { roles: R("Data analyst", "Analytics lead", "State health officer"), noun: "Analysis request", items: ["Risk score run", "Dashboard request", "Forecast", "Data extract"] }],
    dash: ["registry", { roles: R("Data entry operator", "District HMIS manager", "State HMIS officer"), noun: "Report", flow: ["SUBMITTED", "VALIDATED", "APPROVED", "PUBLISHED"], items: ["Monthly HMIS report", "Facility daily report", "Data correction", "Indicator review"] }],
    gis: ["registry", { roles: R("GIS operator", "GIS admin", "State health officer"), noun: "Map request", items: ["Facility geo-tag", "Outbreak map", "Coverage map", "Boundary update"] }],
    crvs: ["registry", { roles: R("Registrar (birth & death)", "Chief registrar office", "District registrar"), noun: "Registration", flow: ["RECEIVED", "VERIFIED", "REGISTERED", "CERTIFICATE ISSUED"], items: ["Birth registration", "Death registration", "Delayed registration", "Certificate correction"] }],
    secure: ["registry", { roles: R("Security analyst", "CISO", "Audit officer"), noun: "Security event", flow: ["DETECTED", "TRIAGED", "CONTAINED", "CLOSED"], items: ["Unusual login", "Access review", "Consent misuse check", "Audit log check"] }],
    lcss: ["registry", { roles: R("Enumerator", "Census supervisor", "District animal husbandry officer"), noun: "Survey batch", items: ["Village livestock count", "Sample survey", "Data correction", "Re-survey"] }],
    research: ["registry", { roles: R("Researcher", "Ethics committee", "State research officer"), noun: "Data access request", items: ["De-identified data request", "Study approval", "Protocol change", "Publication review"] }],
    meddir: ["registry", { roles: R("Directory editor", "Directory admin", "Drug controller"), noun: "Listing request", items: ["New medicine listing", "Price update", "Generic mapping", "Banned drug flag"] }],
    matri: ["registry", { roles: R("Profile moderator", "Platform admin", "Grievance officer"), noun: "Profile review", flow: ["SUBMITTED", "ID VERIFIED", "APPROVED", "PUBLISHED"], stop: ["REJECTED (UNDER AGE / FAKE)"], items: ["New profile", "Photo change", "Report abuse", "Profile update"] }],
    hr: ["edu", { roles: R("HR executive", "HR manager", "District health officer"), noun: "HR request", flow: ["SUBMITTED", "REVIEWED", "APPROVED", "DONE"], items: ["Leave request", "Transfer request", "New posting", "Attendance correction"] }],
    training: ["edu", { roles: R("Faculty / trainer", "Institute admin", "State training officer"), items: ["Emergency care course", "NCD screening training", "Nursing refresher", "Lab safety", "Digital health basics"] }],
    lms: ["edu", { roles: R("Teacher", "School admin", "Block education officer"), items: ["Class 8 science", "Class 10 maths", "Health & hygiene", "Spoken English", "Computer basics"], fac: "School" }],
    videos: ["edu", { roles: R("Expert / creator", "Content admin", "Content reviewer"), noun: "Video", flow: ["UPLOADED", "REVIEWED", "APPROVED", "PUBLISHED"], items: ["Diabetes care video", "Money basics video", "Yoga video", "Mental wellness talk"], fac: "Channel", amt: [0, 0] }],
    sexed: ["edu", { roles: R("Educator / counsellor", "Programme admin", "District officer"), noun: "Session", items: ["Puberty awareness (school)", "Safe touch session", "Parent session", "Teacher training"], amt: [0, 0], fac: "School" }],
    ewealth: ["edu", { roles: R("Educator", "Programme admin", "Reviewer"), items: ["Budgeting basics", "Saving & insurance", "Digital payments safety", "Loans & credit"], amt: [0, 0] }],
    agri: ["edu", { roles: R("Krishi expert", "KVK admin", "District agriculture officer"), noun: "Farmer query", flow: ["ASKED", "ASSIGNED", "ANSWERED", "FIELD VISIT DONE"], items: ["Crop disease", "Soil test", "Seed advice", "Weather advisory", "Scheme help"], amt: [0, 0], fac: "KVK" }],
    jobs: ["edu", { roles: R("Recruiter", "Employer admin", "District employment officer"), noun: "Job application", flow: ["APPLIED", "SHORTLISTED", "INTERVIEW", "HIRED"], items: ["Staff nurse", "Lab technician", "Data entry operator", "Pharmacist", "Ward assistant"], amt: [0, 0], fac: "Employer" }],
    nutri: ["edu", { roles: R("Dietitian", "Nutrition admin", "Reviewer"), noun: "Diet plan request", flow: ["REQUESTED", "ASSESSED", "PLAN SHARED", "FOLLOW-UP DONE"], items: ["Diabetes diet", "Pregnancy nutrition", "Child nutrition", "Weight management"], amt: [0, 0], fac: "Nutrition desk" }],
    ecom: ["shop", { roles: R("Seller", "Store admin", "Platform admin") }],
    fmcg: ["shop", { roles: R("Retailer", "Store manager", "Platform admin"), items: ["Rice & dal pack", "Cooking oil", "Atta 10 kg", "Tea & sugar", "Cleaning combo", "Snacks pack"] }],
    ott: ["shop", { roles: R("Content partner", "Platform admin", "Content reviewer"), noun: "Subscription", flow: ["STARTED", "ACTIVE", "RENEWED"], stop: ["CANCELLED"], items: ["Monthly plan", "Yearly plan", "Family plan", "Student plan"] }],
    ngo: ["comm", { roles: R("Field coordinator", "NGO admin", "District officer"), fac: "NGO" }],
    yogactr: ["comm", { roles: R("Yoga instructor", "Centre admin", "District AYUSH officer"), items: ["Morning batch", "Evening batch", "Senior citizen yoga", "Pregnancy yoga", "Yoga day camp"] }],
    spiritual: ["comm", { roles: R("Centre coordinator", "Trust admin", "District officer"), items: ["Meditation session", "Satsang", "Healing camp", "Retreat"] }],
    aarti: ["comm", { roles: R("Temple coordinator", "Trust admin", "District officer"), noun: "Booking", items: ["Live aarti slot", "Special pooja", "Prasad delivery", "Annadaan"], fac: "Temple" }],
    env: ["insp", { roles: R("Environmental health inspector", "District environment officer", "State officer"), items: ["Water sample", "Air quality check", "Food premises inspection", "Sanitation check"] }],
    slaughter: ["insp", { roles: R("Veterinary inspector", "Plant manager", "District animal husbandry officer"), items: ["Ante-mortem inspection", "Hygiene audit", "Licence check", "Waste disposal check"] }]
  };
  var PROG = { npncd: "NP-NCD", ntep: "NTEP", nvbdcp: "NVBDCP", nipi: "Anaemia Mukt Bharat", nphce: "NPHCE", nmhp: "NMHP", pmndp: "PMNDP", npcbvi: "NPCBVI", nohp: "NOHP", nppcd: "NPPCD", nacp: "NACP", nvhcp: "NVHCP", nrcp: "NRCP", snake: "Snakebite programme", ntcp: "NTCP", nlep: "NLEP", nppcf: "NPPCF", niddcp: "NIDDCP", surv: "IDSP", program: "Programme monitoring" };
  var PITEMS = { npncd: ["BP screening positive", "Diabetes screening positive", "Oral cancer suspect", "Follow-up due"], ntep: ["Presumptive TB", "TB notified", "Treatment adherence", "Nikshay Poshan payment"], nvbdcp: ["Fever with malaria test", "Dengue positive", "Larva survey", "Fogging request"], nipi: ["Anaemic child", "IFA distribution", "Hb test camp", "Pregnant woman anaemic"], nphce: ["Elderly screening", "Geriatric clinic referral", "Home bound elderly", "Fall risk"], nmhp: ["Counselling referral", "Follow-up due", "Tele-MANAS referral", "Awareness camp"], pmndp: ["Dialysis slot request", "Patient referral", "Machine downtime", "Follow-up"], npcbvi: ["Cataract surgery", "School eye screening", "Spectacles distribution", "Diabetic eye check"], nohp: ["Dental screening", "Oral cancer suspect", "School dental camp"], nppcd: ["Hearing screening", "Hearing aid request", "Newborn hearing test"], nacp: ["ICTC test", "ART follow-up", "PPTCT case", "Outreach report"], nvhcp: ["Hepatitis B positive", "Hepatitis C treatment", "Vaccination of HCW"], nrcp: ["Dog bite case", "ARV stock report", "Rabies suspect"], snake: ["Snakebite case", "ASV stock report", "Referral"], ntcp: ["Tobacco cessation referral", "COTPA challan", "School awareness"], nlep: ["Leprosy suspect", "MDT started", "Disability care"], nppcf: ["Water fluoride test", "Dental fluorosis case", "Skeletal fluorosis case"], niddcp: ["Salt iodine test", "Goitre survey", "Awareness"], surv: ["Fever cluster", "Diarrhoea outbreak", "Suspected measles", "Lab confirmed case"], program: ["Monthly review", "Indicator drop", "Field visit report"] };
  ["lsd", "fmd", "zoonotic", "brucella", "ppr", "poultry", "csf", "ascad", "animsurv"].forEach(function (k) {
    S[k] = ["prog", { roles: R("Livestock development officer", "District animal husbandry officer", "State nodal officer"), items: ["Suspected case reported", "Vaccination round", "Sample sent to lab", "Movement restriction", "Outbreak closed"], fac: "Veterinary dispensary" }];
  });
  Object.keys(PROG).forEach(function (k) { S[k] = ["prog", { roles: R("Block programme officer", "District programme officer", "State nodal officer"), items: PITEMS[k], noun: k === "surv" ? "Alert" : "Case report" }]; });

  function cfg(svc) {
    var m = S[svc] || ["registry", {}], a = A[m[0]], o = m[1] || {};
    var lbl = o.roles || a.roles.map(function (x) { return x[0]; });
    var ks = ["op", "admin", "officer"];
    return {
      arch: m[0], A: a, noun: o.noun || a.noun, pre: a.pre, flow: o.flow || a.flow, stop: o.stop || a.stop, items: o.items || a.items, fac: o.fac || a.fac, amt: o.amt || a.amt,
      roles: ks.map(function (k, i) { var ar = a.roles[i]; return { k: k, label: lbl[i], id: i === 0 && /doctor|dentist|physio|specialist|counsellor|practitioner|tele-doctor|medical officer/i.test(lbl[i]) ? "HPR ID" : ar[1], ic: ar[2], ph: i === 2 ? "e.g. EMP-20431" : "e.g. MH-PN-104233" }; })
    };
  }

  /* ======================= public API ======================= */
  var SPECIAL = {};
  window.BHPROV = {
    roles: function (svc) { return SPECIAL[svc] && SPECIAL[svc].roles ? SPECIAL[svc].roles : cfg(svc).roles; },
    open: function (svc, sess) { openConsole(svc, sess); },
    register: function (svc, def) { SPECIAL[svc] = def; },
    cfg: cfg,
    u: { esc: esc, get: get, put: put, rng: rng, seedOf: seedOf, pick: pick, int: int, person: person, mob: mob, maskM: maskM, DAY: DAY, today0: today0, fdt: fdt, fd: fd, money: money, toast: toast, pill: pill, table: table, stat: stat, bars: bars, card: card, csv: csv, modal: modal, closeModal: closeModal, mhead: mhead, formVals: formVals, AREAS: AREAS }
  };

  /* ======================= console shell ======================= */
  var root = null, C = null; // C = {svc, sess, name, icon, nav, views, route}
  function svcName(svc) { var t = document.querySelector('.ss-tile[data-s="' + svc + '"] b'); if (t) return t.textContent.trim(); try { var s = SV.filter(function (x) { return x.k === svc; })[0]; if (s) return s.name; } catch (e) { } return svc; }
  function svcIcon(svc) { var t = document.querySelector('.ss-tile[data-s="' + svc + '"] .ic'); return t ? t.innerHTML : "🏥"; }
  function openConsole(svc, sess) {
    if (!root) {
      root = document.createElement("div"); root.id = "pc-root"; root.setAttribute("role", "dialog"); root.setAttribute("aria-modal", "true"); root.setAttribute("aria-label", "Provider dashboard"); document.body.appendChild(root);
      root.addEventListener("click", onClick);
      root.addEventListener("submit", function (e) { var f = e.target; if (f.dataset.f && C && C.forms && C.forms[f.dataset.f]) { e.preventDefault(); C.forms[f.dataset.f](f); } });
      root.addEventListener("change", function (e) { var t = e.target; if (t.dataset.chg && C && C.on && C.on[t.dataset.chg]) C.on[t.dataset.chg](t); });
      root.addEventListener("input", function (e) { var t = e.target; if (t.dataset.inp && C && C.on && C.on[t.dataset.inp]) C.on[t.dataset.inp](t); });
      document.addEventListener("keydown", function (e) { if (e.key === "Escape" && root.classList.contains("is-on") && !document.querySelector("#pc-modal.is-on")) closeConsole(); });
    }
    C = { svc: svc, sess: sess, name: svcName(svc), icon: svcIcon(svc), on: {}, forms: {}, acts: {} };
    var def = SPECIAL[svc] ? SPECIAL[svc].build(C, window.BHPROV.u) : generic(C);
    C.nav = def.nav; C.views = def.views; C.route = def.nav[0][0];
    root.classList.add("is-on"); document.documentElement.style.overflow = "hidden";
    render();
  }
  function closeConsole() { if (root) { root.classList.remove("is-on"); root.innerHTML = ""; } closeModal(); document.documentElement.style.overflow = ""; }
  window.BHPROV.close = closeConsole;
  window.BHPROV.go = function (r) { if (C) { C.route = r; render(); } };
  window.BHPROV.refresh = function () { if (C) renderView(); };
  function render() {
    var s = C.sess, nav = C.nav, rt = C.route, cur = nav.filter(function (n) { return n[0] === rt; })[0] || nav[0];
    root.innerHTML = '<aside class="pc-side" aria-label="Dashboard menu"><div class="pc-brand"><div class="ic" aria-hidden="true">' + C.icon + "</div><div><b>" + esc(C.name) + "</b><small>Provider dashboard</small></div></div>" +
      nav.map(function (n) { return '<button type="button" class="pc-nav" data-pc="nav" data-r="' + n[0] + '"' + (n[0] === cur[0] ? ' aria-current="page"' : "") + '><span aria-hidden="true">' + n[2] + "</span>" + esc(n[1]) + "</button>"; }).join("") +
      '<div class="pc-me"><b>' + esc(s.name) + "</b><br>" + esc(s.roleLabel) + "<br>" + esc(s.org || "") + (s.district ? " · " + esc(s.district) : "") + "<br>ID: " + esc(s.id) + "</div></aside>" +
      '<div class="pc-main"><header class="pc-top"><h1>' + esc(cur[1]) + '</h1><span class="pc-role">' + esc(s.roleLabel) + " · " + esc(s.name) + '</span><button type="button" class="pc-b s" data-pc="logout">Log out</button><button type="button" class="pc-b s" data-pc="close" aria-label="Close dashboard">✕ Close</button></header><main class="pc-view" id="pc-view" tabindex="-1"></main></div>';
    renderView();
  }
  function renderView() {
    var v = root.querySelector("#pc-view"); if (!v) return;
    try { v.innerHTML = C.views[C.route](); } catch (e) { v.innerHTML = '<div class="pc-warn">Could not show this page: ' + esc(e.message) + "</div>"; if (window.console) console.error(e); }
  }
  function onClick(e) {
    var b = e.target.closest && e.target.closest("[data-pc]"); if (!b) return;
    var a = b.dataset.pc;
    if (a === "nav") { C.route = b.dataset.r; render(); var v = root.querySelector("#pc-view"); if (v) v.focus(); }
    else if (a === "close") closeConsole();
    else if (a === "logout") { if (window.BHAUTH) window.BHAUTH.logoutProvider(C.svc); closeConsole(); toast("Logged out.", "ok"); }
    else if (C.acts[a]) C.acts[a](b);
  }
  /* actions fired from inside #pc-modal */
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("#pc-modal [data-pc]"); if (!b || !C) return;
    if (C.acts[b.dataset.pc]) C.acts[b.dataset.pc](b);
  });
  document.addEventListener("submit", function (e) {
    var f = e.target; if (!f.closest || !f.closest("#pc-modal") || !C) return;
    if (f.dataset.f && C.forms[f.dataset.f]) { e.preventDefault(); C.forms[f.dataset.f](f); }
  });

  /* ======================= generic engine ======================= */
  function generic(C) {
    var c = cfg(C.svc), s = C.sess, role = s.role, A0 = c.A;
    var KEY = "bh-pc-" + C.svc + "-" + (role === "officer" ? "off-" : "") + String(s.id).toUpperCase();
    var D = get(KEY, null);
    var allSt = c.flow.concat(c.stop);
    if (!D) D = seed();
    function save() { put(KEY, D); }
    function seed() {
      var r = rng(seedOf(KEY)), t0 = Date.now(), reqs = [];
      for (var i = 0; i < 26; i++) {
        var created = t0 - int(r, 0, 7 * 24) * 36e5 - int(r, 0, 59) * 6e4;
        var idx = Math.min(c.flow.length - 1, Math.floor(r() * (c.flow.length + 0.6)));
        var stopIt = r() < 0.1;
        var st = stopIt ? c.stop[0] : c.flow[idx];
        var hist = [{ s: c.flow[0], t: created, by: "Citizen (online)" }];
        var tt = created;
        for (var j = 1; j <= (stopIt ? 0 : idx); j++) { tt += int(r, 20, 600) * 6e4; hist.push({ s: c.flow[j], t: Math.min(tt, t0), by: s.name }); }
        if (stopIt) hist.push({ s: st, t: created + 36e5, by: s.name, reason: "Requested by citizen" });
        reqs.push({ id: c.pre + "-" + (240100 + i), who: person(r), mob: mob(r), item: pick(r, c.items), area: pick(r, AREAS), pri: r() < 0.18 ? "Urgent" : "Normal", st: st, t: created, hist: hist, amt: c.amt[1] ? Math.round((c.amt[0] + r() * (c.amt[1] - c.amt[0])) / 10) * 10 : 0, staff: "" });
      }
      reqs.sort(function (a, b) { return b.t - a.t; });
      var staff = [0, 1, 2, 3, 4].map(function (i) { return { n: person(r), r: A0.staff[i % A0.staff.length], duty: r() < 0.75, m: mob(r) }; });
      var facs = [];
      for (var f = 0; f < 7; f++) { var tot = int(r, 40, 400); facs.push({ n: pick(r, AREAS) + " " + c.fac, tot: tot, done: int(r, Math.floor(tot * .55), tot), pend: int(r, 0, 40), late: int(r, 0, 12), verified: r() < 0.8 }); }
      return { reqs: reqs, res: A0.res.seed(r, c.items), staff: staff, facs: facs, prof: { status: "Not submitted" }, n: 240100 + 26 };
    }
    var isOff = role === "officer", isAdmin = role === "admin";
    function next(st) { var i = c.flow.indexOf(st); return i >= 0 && i < c.flow.length - 1 ? c.flow[i + 1] : null; }
    function open_(r) { return c.flow.indexOf(r.st) >= 0 && r.st !== c.flow[c.flow.length - 1]; }
    function find(id) { return D.reqs.filter(function (x) { return x.id === id; })[0]; }
    var q = { st: "", txt: "" };

    function kpis() {
      var t = today0(), todayN = D.reqs.filter(function (r) { return r.t >= t; }).length, pend = D.reqs.filter(open_).length,
        done = D.reqs.filter(function (r) { return r.st === c.flow[c.flow.length - 1]; }).length, rev = D.reqs.filter(function (r) { return r.st === c.flow[c.flow.length - 1]; }).reduce(function (a, r) { return a + r.amt; }, 0);
      return '<div class="pc-stats">' + stat("New today", todayN) + stat("Pending action", pend) + stat("Completed (7 days)", done) + (c.amt[1] ? stat("Collected (7 days)", money(rev)) : stat("Urgent open", D.reqs.filter(function (r) { return open_(r) && r.pri === "Urgent"; }).length)) + "</div>";
    }
    function reqRow(showAct) {
      return [{ h: "ID", v: function (r) { return r.id; } }, { h: "Citizen", html: function (r) { return esc(r.who) + '<br><small style="color:#6B7280">' + maskM(r.mob) + " · " + esc(r.area) + "</small>"; } },
        { h: c.noun, v: function (r) { return r.item; } }, { h: "Received", v: function (r) { return fdt(r.t); } },
        { h: "Priority", html: function (r) { return r.pri === "Urgent" ? pill("URGENT") : "Normal"; } }, { h: "Status", html: function (r) { return pill(r.st); } },
        { h: "", html: function (r) { var n = next(r.st); return (showAct && n && open_(r) ? '<button type="button" class="pc-b s p" data-pc="adv" data-id="' + r.id + '">→ ' + esc(n) + "</button>" : "") + '<button type="button" class="pc-b s" data-pc="view" data-id="' + r.id + '">View</button>'; } }];
    }
    function verifyBanner() {
      if (isOff) return "";
      var p = D.prof.status;
      if (p === "Verified") return "";
      return '<div class="pc-warn">Your registration is <b>' + esc(p.toLowerCase()) + '</b>. ' + (p === "Not submitted" ? 'Submit your documents in <button type="button" class="pc-b s" data-pc="nav" data-r="profile">My profile</button> so the registry can verify you.' : "The government registry will verify it once the central server is connected.") + "</div>";
    }
    var note = '<div class="pc-note">Sample records are shown so you can see how the dashboard works. Real requests will appear here once this ' + esc(c.fac.toLowerCase()) + " is connected to the live server.</div>";

    var views = {};
    views.home = function () {
      var open = D.reqs.filter(open_).sort(function (a, b) { return (b.pri === "Urgent") - (a.pri === "Urgent") || a.t - b.t; }).slice(0, 6);
      var by = allSt.map(function (st) { return [st, D.reqs.filter(function (r) { return r.st === st; }).length]; });
      return verifyBanner() + note + kpis() + card("Needs your action", table(reqRow(true), open, "Nothing pending. Well done!"), '<button type="button" class="pc-b s" data-pc="nav" data-r="reqs">See all</button>') +
        '<div class="pc-g2">' + card(c.noun + "s by status", bars(by)) + card("Last 7 days", bars(days())) + "</div>";
    };
    function days() { var out = []; for (var i = 6; i >= 0; i--) { var a = today0() - i * DAY, b = a + DAY; out.push([new Date(a).toLocaleDateString("en-IN", { weekday: "short", day: "numeric" }), D.reqs.filter(function (r) { return r.t >= a && r.t < b; }).length]); } return out; }
    views.reqs = function () {
      var rows = D.reqs.filter(function (r) { return (!q.st || r.st === q.st) && (!q.txt || (r.id + " " + r.who + " " + r.item + " " + r.mob).toLowerCase().indexOf(q.txt.toLowerCase()) >= 0); });
      return '<div class="pc-filters"><select data-chg="fst" aria-label="Filter by status"><option value="">All statuses</option>' + allSt.map(function (x) { return '<option' + (q.st === x ? " selected" : "") + ">" + esc(x) + "</option>"; }).join("") + '</select><input type="search" data-inp="ftx" value="' + esc(q.txt) + '" placeholder="Search name, ID, mobile" aria-label="Search">' +
        (!isOff ? '<button type="button" class="pc-b p" data-pc="newreq">+ New ' + esc(c.noun.toLowerCase()) + "</button>" : "") + '<button type="button" class="pc-b" data-pc="csvreq">⬇ CSV</button></div>' +
        '<div id="pc-rq">' + table(reqRow(!isOff), rows, "No matching records.") + "</div>";
    };
    C.on.fst = function (t) { q.st = t.value; renderGen(); };
    C.on.ftx = function (t) { q.txt = t.value; var box = root.querySelector("#pc-rq"); if (box) { var rows = D.reqs.filter(function (r) { return (!q.st || r.st === q.st) && (!q.txt || (r.id + " " + r.who + " " + r.item + " " + r.mob).toLowerCase().indexOf(q.txt.toLowerCase()) >= 0); }); box.innerHTML = table(reqRow(!isOff), rows, "No matching records."); } };
    function renderGen() { window.BHPROV.refresh(); }
    C.acts.csvreq = function () { csv(C.svc + "-" + c.noun.toLowerCase().replace(/\W+/g, "-"), [{ h: "ID", v: function (r) { return r.id; } }, { h: "Citizen", v: function (r) { return r.who; } }, { h: "Mobile", v: function (r) { return maskM(r.mob); } }, { h: c.noun, v: function (r) { return r.item; } }, { h: "Received", v: function (r) { return new Date(r.t).toISOString(); } }, { h: "Priority", v: function (r) { return r.pri; } }, { h: "Status", v: function (r) { return r.st; } }, { h: "Amount", v: function (r) { return r.amt; } }], D.reqs); };
    C.acts.view = function (b) {
      var r = find(b.dataset.id); if (!r) return;
      var i = c.flow.indexOf(r.st), stopped = c.stop.indexOf(r.st) >= 0, n = next(r.st);
      var acts = "";
      if (!isOff && !stopped && n && open_(r)) acts += '<button type="button" class="pc-b p" data-pc="adv" data-id="' + r.id + '">Mark as ' + esc(n) + "</button>";
      if (!isOff && !stopped && open_(r)) acts += c.stop.map(function (x) { return '<button type="button" class="pc-b d" data-pc="stop" data-id="' + r.id + '" data-s="' + esc(x) + '">' + esc(x.charAt(0) + x.slice(1).toLowerCase()) + "</button>"; }).join("");
      if (isAdmin && open_(r)) acts += '<select data-asg="' + r.id + '" aria-label="Assign staff"><option value="">Assign staff…</option>' + D.staff.map(function (x) { return "<option" + (r.staff === x.n ? " selected" : "") + ">" + esc(x.n) + "</option>"; }).join("") + '</select><button type="button" class="pc-b" data-pc="asg" data-id="' + r.id + '">Assign</button>';
      modal(mhead(r.id + " · " + r.item) + '<div class="pc-steps">' + c.flow.map(function (x, k) { return '<span class="' + (stopped ? "" : k <= i ? "is-on" : "") + '">' + esc(x) + "</span>"; }).join("") + (stopped ? '<span class="x">' + esc(r.st) + "</span>" : "") + "</div>" +
        '<div class="pc-gm"><div><b>Citizen:</b> ' + esc(r.who) + "<br><b>Mobile:</b> " + maskM(r.mob) + "<br><b>Area:</b> " + esc(r.area) + "</div><div><b>Received:</b> " + fdt(r.t) + "<br><b>Priority:</b> " + esc(r.pri) + (r.amt ? "<br><b>Amount:</b> " + money(r.amt) : "") + (r.staff ? "<br><b>Assigned to:</b> " + esc(r.staff) : "") + "</div></div>" +
        "<h3 style=\"margin:16px 0 8px\">History</h3><ul class=\"pc-tl\">" + r.hist.map(function (h) { return "<li><b>" + esc(h.s) + "</b> <small>" + fdt(h.t) + " · " + esc(h.by) + "</small>" + (h.reason ? "<div><small>Reason: " + esc(h.reason) + "</small></div>" : "") + "</li>"; }).join("") + "</ul>" +
        '<div class="pc-acts">' + acts + "</div>" + (isOff ? '<div class="pc-note" style="margin-top:12px">Officers can view and download records. Changes are made by the facility.</div>' : ""));
    };
    C.acts.adv = function (b) {
      var r = find(b.dataset.id), n = r && next(r.st); if (!n || isOff) return;
      r.st = n; r.hist.push({ s: n, t: Date.now(), by: s.name + " (" + s.roleLabel + ")" }); save();
      toast(r.id + " → " + n, "ok"); if (document.querySelector("#pc-modal.is-on")) C.acts.view({ dataset: { id: r.id } }); renderGen();
    };
    C.acts.stop = function (b) {
      var r = find(b.dataset.id); if (!r) return;
      modal(mhead(b.dataset.s.charAt(0) + b.dataset.s.slice(1).toLowerCase() + " · " + r.id) + '<form data-f="stopf" data-id="' + r.id + '" data-s="' + esc(b.dataset.s) + '"><label for="pc-rs">Reason (required)</label><textarea id="pc-rs" name="reason" class="pc-fw" rows="3" maxlength="300"></textarea><div class="pc-acts"><button class="pc-b d">Confirm</button><button type="button" class="pc-b" data-pc-close>Back</button></div></form>');
    };
    C.forms.stopf = function (f) {
      var v = formVals(f), r = find(f.dataset.id); if (!v.reason || v.reason.length < 3) { toast("Please write a reason.", "err"); return; }
      r.st = f.dataset.s; r.hist.push({ s: r.st, t: Date.now(), by: s.name + " (" + s.roleLabel + ")", reason: v.reason }); save(); closeModal(); toast(r.id + " marked " + r.st.toLowerCase(), "ok"); renderGen();
    };
    C.acts.asg = function (b) { var r = find(b.dataset.id), sel = document.querySelector('#pc-modal [data-asg="' + r.id + '"]'); if (!sel || !sel.value) { toast("Choose a staff member first.", "err"); return; } r.staff = sel.value; r.hist.push({ s: "ASSIGNED TO " + sel.value.toUpperCase(), t: Date.now(), by: s.name }); save(); toast("Assigned to " + sel.value, "ok"); C.acts.view({ dataset: { id: r.id } }); renderGen(); };
    C.acts.newreq = function () {
      modal(mhead("New " + c.noun.toLowerCase()) + '<form data-f="newf"><div class="pc-gm"><div><label for="pc-n1">Citizen name</label><input id="pc-n1" name="who" class="pc-fw" maxlength="60"></div><div><label for="pc-n2">Mobile number</label><input id="pc-n2" name="mob" class="pc-fw" inputmode="numeric" maxlength="10"></div>' +
        '<div><label for="pc-n3">' + esc(c.noun) + '</label><select id="pc-n3" name="item" class="pc-fw">' + c.items.map(function (x) { return "<option>" + esc(x) + "</option>"; }).join("") + '</select></div><div><label for="pc-n4">Area</label><input id="pc-n4" name="area" class="pc-fw" maxlength="40"></div>' +
        '<div><label for="pc-n5">Priority</label><select id="pc-n5" name="pri" class="pc-fw"><option>Normal</option><option>Urgent</option></select></div>' + (c.amt[1] ? '<div><label for="pc-n6">Amount (₹)</label><input id="pc-n6" name="amt" class="pc-fw" inputmode="decimal"></div>' : "") + '</div><label class="pc-chk"><input type="checkbox" name="ok"> The citizen agreed to share these details with this ' + esc(c.fac.toLowerCase()) + '.</label><div class="pc-acts"><button class="pc-b p">Save</button><button type="button" class="pc-b" data-pc-close>Cancel</button></div></form>');
    };
    C.forms.newf = function (f) {
      var v = formVals(f);
      if (v.who.length < 2) return toast("Enter the citizen's name.", "err");
      if (!/^[6-9]\d{9}$/.test(v.mob)) return toast("Enter a valid 10-digit mobile number.", "err");
      if (!v.ok) return toast("Please confirm the citizen's consent.", "err");
      var id = c.pre + "-" + (D.n++);
      D.reqs.unshift({ id: id, who: v.who, mob: v.mob, item: v.item, area: v.area || "—", pri: v.pri, st: c.flow[0], t: Date.now(), hist: [{ s: c.flow[0], t: Date.now(), by: s.name + " (" + s.roleLabel + ")" }], amt: +v.amt || 0, staff: "" });
      save(); closeModal(); toast(id + " created", "ok"); renderGen();
    };

    views.res = function () {
      var cols = A0.res.cols.map(function (cc) { return { h: cc[0], num: !!cc[2], html: function (r) { var v = r[cc[1]]; return /^(Status|Grade)$/.test(cc[0]) ? pill(v) : esc(v); }, v: function (r) { return r[cc[1]]; } }; });
      if (!isOff) cols.push({ h: "", html: function (r) { return '<button type="button" class="pc-b s d" data-pc="resdel" data-i="' + D.res.indexOf(r) + '">Remove</button>'; } });
      return card(A0.res.name, table(cols, D.res), (!isOff ? '<button type="button" class="pc-b p s" data-pc="resadd">+ Add</button>' : "") + '<button type="button" class="pc-b s" data-pc="rescsv">⬇ CSV</button>');
    };
    C.acts.rescsv = function () { csv(C.svc + "-" + A0.res.name.toLowerCase().replace(/\W+/g, "-"), A0.res.cols.map(function (cc) { return { h: cc[0], v: function (r) { return r[cc[1]]; } }; }), D.res); };
    C.acts.resdel = function (b) { var i = +b.dataset.i; if (D.res[i] && confirm("Remove this row?")) { D.res.splice(i, 1); save(); renderGen(); } };
    C.acts.resadd = function () {
      modal(mhead("Add to " + A0.res.name.toLowerCase()) + '<form data-f="resf"><div class="pc-gm">' + A0.res.cols.map(function (cc, i) { return '<div><label for="pc-r' + i + '">' + esc(cc[0]) + '</label><input id="pc-r' + i + '" name="' + cc[1] + '" class="pc-fw"' + (cc[2] ? ' inputmode="numeric"' : "") + "></div>"; }).join("") + '</div><div class="pc-acts"><button class="pc-b p">Add</button><button type="button" class="pc-b" data-pc-close>Cancel</button></div></form>');
    };
    C.forms.resf = function (f) {
      var v = formVals(f), first = A0.res.cols[0][1]; if (!v[first]) return toast("Fill in " + A0.res.cols[0][0] + ".", "err");
      A0.res.cols.forEach(function (cc) { if (cc[2]) v[cc[1]] = +v[cc[1]] || 0; }); D.res.unshift(v); save(); closeModal(); toast("Added", "ok"); renderGen();
    };

    views.staff = function () {
      return card("Staff", table([{ h: "Name", v: function (r) { return r.n; } }, { h: "Role", v: function (r) { return r.r; } }, { h: "Mobile", v: function (r) { return maskM(r.m); } }, { h: "Duty", html: function (r) { return pill(r.duty ? "On duty" : "Off duty"); } },
        { h: "", html: function (r) { var i = D.staff.indexOf(r); return '<button type="button" class="pc-b s" data-pc="duty" data-i="' + i + '">' + (r.duty ? "Mark off duty" : "Mark on duty") + "</button>"; } }], D.staff), '<button type="button" class="pc-b p s" data-pc="staffadd">+ Add staff</button>');
    };
    C.acts.duty = function (b) { var x = D.staff[+b.dataset.i]; x.duty = !x.duty; save(); renderGen(); };
    C.acts.staffadd = function () { modal(mhead("Add staff") + '<form data-f="stf"><div class="pc-gm"><div><label for="pc-s1">Name</label><input id="pc-s1" name="n" class="pc-fw"></div><div><label for="pc-s2">Role</label><select id="pc-s2" name="r" class="pc-fw">' + A0.staff.map(function (x) { return "<option>" + esc(x) + "</option>"; }).join("") + '</select></div><div><label for="pc-s3">Mobile</label><input id="pc-s3" name="m" class="pc-fw" inputmode="numeric" maxlength="10"></div></div><div class="pc-acts"><button class="pc-b p">Add</button><button type="button" class="pc-b" data-pc-close>Cancel</button></div></form>'); };
    C.forms.stf = function (f) { var v = formVals(f); if (v.n.length < 2 || !/^[6-9]\d{9}$/.test(v.m)) return toast("Enter a name and a valid mobile number.", "err"); D.staff.push({ n: v.n, r: v.r, m: v.m, duty: true }); save(); closeModal(); toast("Staff added", "ok"); renderGen(); };

    views.pay = function () {
      var paid = D.reqs.filter(function (r) { return r.st === c.flow[c.flow.length - 1] && r.amt; });
      var tot = paid.reduce(function (a, r) { return a + r.amt; }, 0);
      return '<div class="pc-stats">' + stat("Collected (7 days)", money(tot)) + stat("Payments", paid.length) + stat("Average", money(paid.length ? Math.round(tot / paid.length) : 0)) + "</div>" +
        card("Payments received", table([{ h: "ID", v: function (r) { return r.id; } }, { h: "Citizen", v: function (r) { return r.who; } }, { h: c.noun, v: function (r) { return r.item; } }, { h: "Date", v: function (r) { return fd(r.hist[r.hist.length - 1].t); } }, { h: "Amount", num: true, v: function (r) { return money(r.amt); } }], paid, "No payments yet."), '<button type="button" class="pc-b s" data-pc="paycsv">⬇ CSV</button>');
    };
    C.acts.paycsv = function () { csv(C.svc + "-payments", [{ h: "ID", v: function (r) { return r.id; } }, { h: "Citizen", v: function (r) { return r.who; } }, { h: "Item", v: function (r) { return r.item; } }, { h: "Amount", v: function (r) { return r.amt; } }], D.reqs.filter(function (r) { return r.st === c.flow[c.flow.length - 1] && r.amt; })); };

    views.rep = function () {
      var it = c.items.map(function (x) { return [x, D.reqs.filter(function (r) { return r.item === x; }).length]; }).sort(function (a, b) { return b[1] - a[1]; });
      var done = D.reqs.filter(function (r) { return r.st === c.flow[c.flow.length - 1]; });
      var tat = done.length ? Math.round(done.reduce(function (a, r) { return a + (r.hist[r.hist.length - 1].t - r.t); }, 0) / done.length / 36e5 * 10) / 10 : 0;
      return '<div class="pc-stats">' + stat("Total (7 days)", D.reqs.length) + stat("Completed", done.length) + stat("Average time to complete", tat + " hrs") + stat("Stopped / cancelled", D.reqs.filter(function (r) { return c.stop.indexOf(r.st) >= 0; }).length) + "</div>" +
        '<div class="pc-g2">' + card("Requests per day", bars(days())) + card("Top " + c.noun.toLowerCase() + " types", bars(it)) + "</div>" + card("Download", '<button type="button" class="pc-b" data-pc="csvreq">⬇ All ' + esc(c.noun.toLowerCase()) + 's (CSV)</button> <button type="button" class="pc-b" data-pc="rescsv">⬇ ' + esc(A0.res.name) + " (CSV)</button>");
    };

    views.profile = function () {
      var p = D.prof;
      return card("My profile", '<div class="pc-g2"><div><b>Name:</b> ' + esc(s.name) + "<br><b>Role:</b> " + esc(s.roleLabel) + "<br><b>ID:</b> " + esc(s.id) + "<br><b>Mobile:</b> " + maskM(s.mobile) + "</div><div><b>Organisation:</b> " + esc(s.org) + "<br><b>District:</b> " + esc(s.district) + "<br><b>Verification:</b> " + pill(p.status) + (p.at ? "<br><small>Submitted " + fdt(p.at) + "</small>" : "") + "</div></div>") +
        (p.status === "Not submitted" ? card("Submit for verification", '<form data-f="verf"><div class="pc-note">The registry checks your ID against ' + (/HPR/.test(c.roles[0].id) && role === "op" ? "the Health Professional Registry (HPR)" : role === "admin" ? "the Health Facility Registry (HFR) / licensing authority" : "your department's records") + '.</div><label class="pc-chk" style="display:flex;gap:8px"><input type="checkbox" name="ok"> I confirm my ID ' + esc(s.id) + ' and details are correct.</label><div class="pc-acts"><button class="pc-b p">Submit for verification</button></div></form>') : "");
    };
    C.forms.verf = function (f) { if (!formVals(f).ok) return toast("Please tick the confirmation box.", "err"); D.prof = { status: "Pending verification", at: Date.now() }; save(); toast("Submitted for verification", "ok"); renderGen(); };

    /* ---- officer views ---- */
    views.ov = function () {
      var F = D.facs, tot = F.reduce(function (a, f) { return a + f.tot; }, 0), done = F.reduce(function (a, f) { return a + f.done; }, 0), pend = F.reduce(function (a, f) { return a + f.pend; }, 0), late = F.reduce(function (a, f) { return a + f.late; }, 0);
      return '<div class="pc-note">District view for <b>' + esc(s.district || "your district") + "</b>. You can see every " + esc(c.fac.toLowerCase()) + " in the district; facilities make the changes.</div>" +
        '<div class="pc-stats">' + stat(c.fac + "s", F.length) + stat(c.noun + "s (7 days)", tot) + stat("Completion rate", Math.round(done / Math.max(1, tot) * 100) + "%") + stat("Delayed over 48 hrs", late) + "</div>" +
        '<div class="pc-g2">' + card("Completed by " + c.fac.toLowerCase(), bars(F.map(function (f) { return [f.n, f.done]; }))) + card("Pending by " + c.fac.toLowerCase(), bars(F.map(function (f) { return [f.n, f.pend]; }))) + "</div>";
    };
    views.facs = function () {
      return card(c.fac + " performance", table([{ h: c.fac, v: function (f) { return f.n; } }, { h: "Total", num: true, v: function (f) { return f.tot; } }, { h: "Completed", num: true, v: function (f) { return f.done; } }, { h: "Rate", num: true, v: function (f) { return Math.round(f.done / f.tot * 100) + "%"; } }, { h: "Pending", num: true, v: function (f) { return f.pend; } }, { h: "Delayed", num: true, v: function (f) { return f.late; } }, { h: "Registry", html: function (f) { return pill(f.verified ? "Verified" : "Pending"); } }], D.facs), '<button type="button" class="pc-b s" data-pc="faccsv">⬇ CSV</button>');
    };
    C.acts.faccsv = function () { csv(C.svc + "-district-performance", [{ h: "Facility", v: function (f) { return f.n; } }, { h: "Total", v: function (f) { return f.tot; } }, { h: "Completed", v: function (f) { return f.done; } }, { h: "Pending", v: function (f) { return f.pend; } }, { h: "Delayed", v: function (f) { return f.late; } }, { h: "Verified", v: function (f) { return f.verified ? "Yes" : "No"; } }], D.facs); };
    views.alerts = function () {
      var al = [];
      D.facs.forEach(function (f) { if (f.late > 6) al.push(["High", f.n, f.late + " " + c.noun.toLowerCase() + "s delayed over 48 hours"]); if (!f.verified) al.push(["Medium", f.n, "Registration not yet verified"]); if (f.done / f.tot < 0.7) al.push(["Medium", f.n, "Completion rate below 70%"]); });
      return card("Alerts", table([{ h: "Level", html: function (a) { return pill(a[0] === "High" ? "OVERDUE" : "DUE"); } }, { h: c.fac, v: function (a) { return a[1]; } }, { h: "Issue", v: function (a) { return a[2]; } }], al, "No alerts right now."));
    };

    var nav;
    if (isOff) nav = [["ov", "Overview", "🏠"], ["facs", c.fac + "s", "🏥"], ["reqs", "All " + c.noun.toLowerCase() + "s", "📋"], ["alerts", "Alerts", "⚠️"], ["rep", "Reports", "📊"], ["profile", "My profile", "🪪"]];
    else if (isAdmin) { nav = [["home", "Home", "🏠"], ["reqs", c.noun + "s", "📋"], ["res", A0.res.name, "📦"], ["staff", "Staff", "👥"]]; if (c.amt[1]) nav.push(["pay", "Payments", "🧾"]); nav.push(["rep", "Reports", "📊"], ["profile", "My profile", "🪪"]); }
    else nav = [["home", "Home", "🏠"], ["reqs", "My " + c.noun.toLowerCase() + "s", "📋"], ["res", A0.res.name, "📦"], ["rep", "Reports", "📊"], ["profile", "My profile", "🪪"]];
    save();
    return { nav: nav, views: views };
  }
})();
