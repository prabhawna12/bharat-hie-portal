/*! Ambulance (108) module for Bharat HIE Portal — built 2026-12-21 — files: src/core/amb108-core.js, src/providers/amb108-providers.js, src/integration/amb108-portal-adapter.js, src/ui/amb108-ui.js */

/* ---- src/core/amb108-core.js ---- */
/* ============================================================================
   Ambulance (108) Module — CORE ENGINE
   Bharat HIE Portal sub-module · namespace: AMB108Core

   Pure business logic. No DOM access. Runs in the browser (window.AMB108Core)
   and in Node (module.exports) so it can be unit-tested.

   Responsibilities
   - Data model, ID generation, validation
   - Request and ambulance state machines (rejects invalid transitions)
   - Role-based access control enforced inside every operation
   - Transaction-safe writes (reload → validate → compare-and-set → save)
   - Append-only audit trail, soft delete only (history is never destroyed)
   - Metrics, reports and injection-safe CSV export

   IMPORTANT: this is a front-end implementation. The browser storage adapter
   is NOT secure production healthcare infrastructure. See
   documentation/PRODUCTION_REQUIREMENTS.md.
   ========================================================================== */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.AMB108Core = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var VERSION = "1.0.0";
  var SCHEMA = 1;

  /* ------------------------------------------------------------------ */
  /* Reference data                                                      */
  /* ------------------------------------------------------------------ */
  var CATEGORIES = [
    ["ROAD_ACCIDENT", "Road accident"], ["CARDIAC", "Cardiac emergency"], ["BREATHING", "Breathing difficulty"],
    ["STROKE", "Stroke symptoms"], ["PREGNANCY", "Pregnancy-related emergency"], ["TRAUMA", "Trauma"],
    ["UNCONSCIOUS", "Unconscious patient"], ["BURNS", "Burns"], ["OTHER", "Other medical emergency"]
  ];
  var PRIORITIES = [["CRITICAL", "Critical", 1], ["HIGH", "High", 2], ["MEDIUM", "Medium", 3], ["ROUTINE", "Routine", 4]];
  var SOURCES = ["108 call", "Citizen portal (SOS page)", "Hospital / PHC referral", "Police / 112 transfer", "Inter-facility transfer", "Walk-in at base", "Other"];
  var REQ_STATUS = {
    PENDING: "Pending dispatch", DISPATCHED: "Ambulance assigned", EN_ROUTE: "On the way to pickup",
    AT_SCENE: "Arrived at pickup", PATIENT_ONBOARD: "Patient onboard", TRANSPORTING: "Transporting to hospital",
    AT_HOSPITAL: "Arrived at hospital", COMPLETED: "Completed", CANCELLED: "Cancelled"
  };
  var ACTIVE_REQ = ["DISPATCHED", "EN_ROUTE", "AT_SCENE", "PATIENT_ONBOARD", "TRANSPORTING", "AT_HOSPITAL"];
  var TERMINAL_REQ = ["COMPLETED", "CANCELLED"];
  var AMB_STATUS = {
    AVAILABLE: "Available", ASSIGNED: "Assigned", TO_PICKUP: "On the way to pickup", AT_SCENE: "At pickup location",
    PATIENT_ONBOARD: "Patient onboard", TO_HOSPITAL: "Transporting to hospital", RETURNING: "Returning",
    MAINTENANCE: "Maintenance", OUT_OF_SERVICE: "Out of service"
  };
  var AMB_ON_CALL = ["ASSIGNED", "TO_PICKUP", "AT_SCENE", "PATIENT_ONBOARD", "TO_HOSPITAL"];
  var AMB_TYPES = ["Basic Life Support (BLS)", "Advanced Life Support (ALS)", "Patient Transport Vehicle", "Neonatal ALS", "102 Mother & child transport"];
  var VEHICLE_CATEGORIES = ["Van", "4x4 / SUV", "Mini-bus", "Two-wheeler first responder", "Boat", "Other"];
  var EQUIPMENT = [["oxygen", "Oxygen"], ["stretcher", "Stretcher"], ["firstAid", "First-aid kit"], ["defib", "Defibrillator (AED)"], ["monitor", "Patient monitor"], ["ventilator", "Transport ventilator"], ["suction", "Suction unit"], ["spineBoard", "Spine board / collar"]];
  var DUTY = { ON_DUTY: "On duty", OFF_DUTY: "Off duty", ON_LEAVE: "On leave" };
  var LOC_SOURCES = { SIMULATED: "Simulated", DEVICE: "Device GPS", API: "Tracking API", MANUAL: "Manually entered" };
  var STATES = ["Andaman and Nicobar Islands", "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chandigarh", "Chhattisgarh", "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jammu and Kashmir", "Jharkhand", "Karnataka", "Kerala", "Ladakh", "Lakshadweep", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Puducherry", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal"];
  var RTO_CODES = ["AN", "AP", "AR", "AS", "BR", "CH", "CG", "DD", "DL", "DN", "GA", "GJ", "HR", "HP", "JK", "JH", "KA", "KL", "LA", "LD", "MP", "MH", "MN", "ML", "MZ", "NL", "OD", "OR", "PY", "PB", "RJ", "SK", "TN", "TS", "TG", "TR", "UP", "UK", "UA", "WB"];

  /* trip stages: request status → next status, ambulance status, time field */
  var STAGES = {
    EN_ROUTE: { from: ["DISPATCHED"], amb: "TO_PICKUP", time: "enRouteAt", label: "Crew left for pickup" },
    AT_SCENE: { from: ["EN_ROUTE"], amb: "AT_SCENE", time: "atSceneAt", label: "Arrived at pickup location" },
    PATIENT_ONBOARD: { from: ["AT_SCENE"], amb: "PATIENT_ONBOARD", time: "pickupAt", label: "Patient picked up" },
    TRANSPORTING: { from: ["PATIENT_ONBOARD"], amb: "TO_HOSPITAL", time: "departAt", label: "Left for hospital" },
    AT_HOSPITAL: { from: ["TRANSPORTING"], amb: "TO_HOSPITAL", time: "hospitalAt", label: "Arrived at hospital" }
  };
  var STAGE_ORDER = ["EN_ROUTE", "AT_SCENE", "PATIENT_ONBOARD", "TRANSPORTING", "AT_HOSPITAL"];
  var SCENE_OUTCOMES = ["Treated at scene", "Transport refused by patient", "Patient taken by other means"];

  /* ------------------------------------------------------------------ */
  /* Roles & permissions (enforced in every operation, not only the UI)  */
  /* ------------------------------------------------------------------ */
  var ROLES = [
    ["superadmin", "Super Administrator"], ["ambadmin", "Ambulance Administrator"], ["dispatcher", "Emergency Dispatcher"],
    ["driver", "Ambulance Driver"], ["emt", "EMT"], ["hospital", "Hospital Coordinator"], ["auditor", "Read-only Auditor"], ["public", "Public (not signed in)"]
  ];
  var A = ["superadmin", "ambadmin"], AD = ["superadmin", "ambadmin", "dispatcher"];
  var PERMS = {
    "request.create": AD, "request.edit": AD, "request.cancel": AD, "request.escalate": AD, "request.complete": AD,
    "request.viewAll": ["superadmin", "ambadmin", "dispatcher", "auditor"],
    "dispatch.assign": AD, "dispatch.reassign": AD, "dispatch.cancel": AD,
    "trip.update": ["superadmin", "ambadmin", "dispatcher", "driver"],
    "trip.handover": ["superadmin", "ambadmin", "emt"],
    "dest.change": AD,
    "hospital.confirm": ["superadmin", "ambadmin", "hospital"],
    "fleet.view": ["superadmin", "ambadmin", "dispatcher", "auditor", "driver", "emt"],
    "fleet.manage": A, "fleet.status": A, "fleet.breakdown": ["superadmin", "ambadmin", "dispatcher", "driver"],
    "fleet.release": ["superadmin", "ambadmin", "dispatcher", "driver"],
    "staff.view": ["superadmin", "ambadmin", "dispatcher", "auditor"], "staff.manage": A, "staff.duty": AD,
    "staff.sensitive": AD,
    "hospital.view": ["superadmin", "ambadmin", "dispatcher", "hospital", "auditor", "driver", "emt"], "hospital.manage": A,
    "location.update": ["superadmin", "ambadmin", "dispatcher", "driver"],
    "reports.view": ["superadmin", "ambadmin", "dispatcher", "auditor"],
    "audit.view": ["superadmin", "ambadmin", "auditor"],
    "pii.full": ["superadmin", "ambadmin", "dispatcher", "driver", "emt", "hospital"],
    "data.admin": ["superadmin"]
  };
  function can(actor, perm) { return !!(actor && PERMS[perm] && PERMS[perm].indexOf(actor.role) >= 0); }
  function roleLabel(r) { for (var i = 0; i < ROLES.length; i++) if (ROLES[i][0] === r) return ROLES[i][1]; return r; }

  /* ------------------------------------------------------------------ */
  /* Errors                                                              */
  /* ------------------------------------------------------------------ */
  function AmbError(code, message, extra) {
    var e = new Error(message); e.name = "AmbError"; e.code = code;
    if (extra) for (var k in extra) if (Object.prototype.hasOwnProperty.call(extra, k)) e[k] = extra[k];
    return e;
  }
  function vErr(fields) { var keys = Object.keys(fields); return AmbError("VALIDATION", keys.map(function (k) { return fields[k]; }).join(" "), { fields: fields }); }
  function deny(msg) { return AmbError("FORBIDDEN", msg || "You do not have permission for this action."); }
  function rule(msg) { return AmbError("RULE", msg); }
  function notFound(what) { return AmbError("NOT_FOUND", what + " not found."); }
  function need(actor, perm) { if (!can(actor, perm)) throw deny("Your role (" + roleLabel(actor && actor.role) + ") cannot perform this action."); }

  /* ------------------------------------------------------------------ */
  /* Utilities                                                           */
  /* ------------------------------------------------------------------ */
  function str(v) { return v == null ? "" : String(v).trim(); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function pad(n, w) { n = String(n); while (n.length < w) n = "0" + n; return n; }
  function ymdCompact(t) { var d = new Date(t); return d.getFullYear() + pad(d.getMonth() + 1, 2) + pad(d.getDate(), 2); }
  function ymd(t) { var d = new Date(t); return d.getFullYear() + "-" + pad(d.getMonth() + 1, 2) + "-" + pad(d.getDate(), 2); }
  function inList(v, list) { return list.indexOf(v) >= 0; }
  function keysOf(pairs) { return pairs.map(function (p) { return p[0]; }); }
  function labelOf(pairs, k) { for (var i = 0; i < pairs.length; i++) if (pairs[i][0] === k) return pairs[i][1]; return k || ""; }
  function prioRank(p) { for (var i = 0; i < PRIORITIES.length; i++) if (PRIORITIES[i][0] === p) return PRIORITIES[i][2]; return 9; }
  function stripCtl(s) { return String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ""); }
  function cleanText(v, max) { var s = stripCtl(str(v)); return s.length > max ? null : s; }
  function digits(s) { return String(s || "").replace(/\D/g, ""); }
  function parseDate(s) { // YYYY-MM-DD only, must be a real calendar date
    s = str(s); if (!s) return "";
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s); if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3], dt = new Date(Date.UTC(y, mo - 1, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d || y < 1950 || y > 2100) return null;
    return s;
  }
  function dateExpired(s, now) { return !!s && s < ymd(now); }
  function daysUntil(s, now) { if (!s) return null; var a = new Date(s + "T00:00:00"), b = new Date(ymd(now) + "T00:00:00"); return Math.round((a - b) / 86400000); }

  /* phone: Indian mobile (+91/0 optional) or landline with STD code */
  function normPhone(v) {
    var raw = str(v); if (!raw) return "";
    if (!/^[+\d][\d\s\-()]*$/.test(raw)) return null;
    var d = digits(raw);
    if (/^(?:91)?[6-9]\d{9}$/.test(d) && (d.length === 10 || d.length === 12)) return d.slice(-10);
    if (/^0[6-9]\d{9}$/.test(d)) return d.slice(1);
    if (/^0[1-9]\d{8,9}$/.test(d)) return d; // landline incl. STD code, 10–11 digits
    return null;
  }
  /* vehicle registration: SS 00 XX 0000 (state RTO code validated) or BH series */
  function normReg(v) {
    var s = str(v).toUpperCase().replace(/[\s\-.]/g, ""); if (!s) return "";
    var bh = /^(\d{2})BH(\d{4})([A-Z]{1,2})$/.exec(s);
    if (bh) return bh[1] + " BH " + bh[2] + " " + bh[3];
    var m = /^([A-Z]{2})(\d{1,2})([A-Z]{0,3})(\d{4})$/.exec(s);
    if (!m || !inList(m[1], RTO_CODES) || +m[2] === 0 || +m[4] === 0) return null;
    return m[1] + " " + pad(m[2], 2) + (m[3] ? " " + m[3] : "") + " " + m[4];
  }
  /* Indian driving licence: SS RR YYYY NNNNNNN (2 letters + 13 digits) */
  function normDL(v) { var s = str(v).toUpperCase().replace(/[\s\-]/g, ""); if (!s) return ""; return /^[A-Z]{2}\d{13}$/.test(s) && inList(s.slice(0, 2), RTO_CODES) ? s : null; }
  function normPin(v) { var s = str(v); if (!s) return ""; return /^[1-9]\d{5}$/.test(s) ? s : null; }

  function maskPhone(p) { p = String(p || ""); return p.length < 4 ? "••••" : p.slice(0, 2) + "••••••" + p.slice(-2); }
  function maskName(n) { n = String(n || ""); if (!n) return ""; return n.split(/\s+/).map(function (w) { return w.charAt(0) + "•••"; }).join(" "); }

  /* ------------------------------------------------------------------ */
  /* Storage adapters                                                    */
  /* ------------------------------------------------------------------ */
  function memoryAdapter() {
    var data = null, rev = 0;
    return { kind: "memory", load: function () { return data; }, rev: function () { return rev; }, save: function (s, r) { data = s; rev = r; }, backupCorrupt: function () {}, clear: function () { data = null; rev = 0; } };
  }
  function localStorageAdapter(key, ls) {
    ls = ls || (typeof localStorage !== "undefined" ? localStorage : null);
    if (!ls) throw AmbError("STORAGE", "Browser storage is not available.");
    var rk = key + ":rev";
    return {
      kind: "localStorage", key: key,
      load: function () { return ls.getItem(key); },
      rev: function () { return +(ls.getItem(rk) || 0); },
      save: function (s, r) {
        try { ls.setItem(key, s); ls.setItem(rk, String(r)); }
        catch (e) { throw AmbError("STORAGE", "Could not save: browser storage is full or blocked (" + (e && e.name) + "). Export your data, then archive old records."); }
      },
      backupCorrupt: function (raw) { try { ls.setItem(key + ":corrupt:" + Date.now(), raw); } catch (e) {} },
      clear: function () { ls.removeItem(key); ls.removeItem(rk); },
      bytes: function () { var s = ls.getItem(key); return s ? s.length * 2 : 0; }
    };
  }

  function emptyDb() {
    return { schema: SCHEMA, rev: 0, seq: {}, requests: [], ambulances: [], staff: [], hospitals: [], dispatches: [], maintenance: [], audit: [], tokens: {}, settings: { dupWindowMin: 30, staleLocationMin: 5, serviceArea: { latMin: 6, latMax: 37.6, lonMin: 68, lonMax: 97.5 } } };
  }

  /* ------------------------------------------------------------------ */
  /* Engine                                                              */
  /* ------------------------------------------------------------------ */
  function createEngine(opts) {
    opts = opts || {};
    var adapter = opts.adapter || memoryAdapter();
    var now = opts.now || function () { return Date.now(); };
    var listeners = [];
    var cache = { raw: undefined, db: null };
    var health = { recovered: false, lastError: null };
    var inTx = false;

    function parse(raw) {
      if (raw == null) return emptyDb();
      try {
        var db = JSON.parse(raw);
        if (!db || typeof db !== "object" || db.schema !== SCHEMA || !Array.isArray(db.requests)) throw new Error("bad shape");
        var e = emptyDb(); for (var k in e) if (db[k] == null) db[k] = e[k];
        return db;
      } catch (err) {
        adapter.backupCorrupt(raw); health.recovered = true;
        return emptyDb();
      }
    }
    function read() {
      var raw = adapter.load();
      if (raw !== cache.raw || !cache.db) { cache.raw = raw; cache.db = parse(raw); }
      return cache.db;
    }
    function emit(evt) { listeners.forEach(function (fn) { try { fn(evt); } catch (e) {} }); }

    /* Transaction: fresh read → mutate draft → compare-and-set → save.
       A thrown error rolls back (nothing is saved). */
    function transact(fn) {
      if (inTx) throw AmbError("CONFLICT", "Another operation is in progress. Try again.");
      inTx = true;
      try {
        for (var attempt = 0; attempt < 3; attempt++) {
          // Snapshot the stored string once; the compare-and-set below compares the
          // whole snapshot (a single atomic read), not a separately stored counter.
          var raw = adapter.load(), db = parse(raw);
          var result = fn(db);
          if (adapter.load() !== raw) { continue; } // someone else wrote meanwhile: redo against fresh data
          db.rev = (db.rev || 0) + 1;
          var out = JSON.stringify(db);
          adapter.save(out, db.rev);
          cache.raw = out; cache.db = db;
          health.lastError = null;
          emit({ type: "change", rev: db.rev });
          return result;
        }
        throw AmbError("CONFLICT", "The record was changed by another user at the same time. Please review and try again.");
      } catch (e) { health.lastError = e; throw e; }
      finally { inTx = false; }
    }
    function nextId(db, prefix, width, daily) {
      var t = now(), k = daily ? prefix + ymdCompact(t) : prefix;
      db.seq[k] = (db.seq[k] || 0) + 1;
      return prefix + "-" + (daily ? ymdCompact(t) + "-" : "") + pad(db.seq[k], width);
    }
    function audit(db, actor, action, entity, entityId, details) {
      db.audit.push({ id: nextId(db, "AUD", 7), at: now(), role: actor ? actor.role : "system", by: actor ? (actor.name || roleLabel(actor.role)) : "system", action: action, entity: entity, entityId: entityId, details: details || {} });
    }
    function find(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }
    function must(db, coll, id, what) { var x = find(db[coll], id); if (!x) throw notFound(what + " " + str(id)); return x; }

    /* ---------- relationships ---------- */
    function activeDispatchOfAmb(db, ambId) { return db.dispatches.filter(function (d) { return d.ambulanceId === ambId && d.status === "ACTIVE"; })[0] || null; }
    function activeDispatchOfStaff(db, staffId) { return db.dispatches.filter(function (d) { return d.status === "ACTIVE" && (d.driverId === staffId || d.emtId === staffId); })[0] || null; }
    function currentDispatch(db, req) { return req.dispatchId ? find(db.dispatches, req.dispatchId) : null; }

    function ambDocIssues(a, t) {
      var out = [];
      if (dateExpired(a.insuranceValidUntil, t)) out.push("insurance expired");
      if (dateExpired(a.fitnessValidUntil, t)) out.push("fitness certificate expired");
      if (dateExpired(a.registrationValidUntil, t)) out.push("registration expired");
      return out;
    }
    function ambEligibility(db, a, t) {
      var why = [];
      var busy = activeDispatchOfAmb(db, a.id);
      if (a.archived) why.push("archived");
      if (a.status === "MAINTENANCE") why.push("under maintenance");
      else if (a.status === "OUT_OF_SERVICE") why.push("out of service");
      else if (busy) why.push("already on an active emergency (" + AMB_STATUS[a.status] + ", " + busy.requestId + ")");
      else if (a.status !== "AVAILABLE") why.push(AMB_STATUS[a.status].toLowerCase() + ", not yet marked available");
      why = why.concat(ambDocIssues(a, t));
      return { ok: !why.length, reasons: why };
    }
    function staffEligibility(db, s, kind, t) {
      var why = [];
      if (!s) return { ok: false, reasons: ["not found"] };
      if (s.kind !== kind) why.push("is not a " + (kind === "DRIVER" ? "driver" : "EMT"));
      if (s.archived) why.push("archived");
      if (s.duty !== "ON_DUTY") why.push(DUTY[s.duty] ? DUTY[s.duty].toLowerCase() : "not on duty");
      if (activeDispatchOfStaff(db, s.id)) why.push("already on an active emergency");
      if (kind === "DRIVER" && dateExpired(s.licenceExpiry, t)) why.push("driving licence expired");
      if (kind === "EMT" && dateExpired(s.certValidUntil, t)) why.push("certification expired");
      return { ok: !why.length, reasons: why };
    }

    /* ---------- access scoping (prevents IDOR) ---------- */
    function canSeeRequest(db, actor, r) {
      if (!actor) return false;
      if (can(actor, "request.viewAll")) return true;
      if (actor.role === "driver" || actor.role === "emt") {
        return db.dispatches.some(function (d) { return d.requestId === r.id && (d.driverId === actor.staffId || d.emtId === actor.staffId); });
      }
      if (actor.role === "hospital") return !!actor.hospitalId && r.destHospitalId === actor.hospitalId;
      return false;
    }
    function viewRequest(db, actor, r) {
      var v = clone(r);
      if (!can(actor, "pii.full")) { v.patientName = maskName(v.patientName); v.contact = maskPhone(v.contact); v.masked = true; if (v.pickup) { v.pickup.lat = v.pickup.lat != null ? Math.round(v.pickup.lat * 100) / 100 : null; v.pickup.lon = v.pickup.lon != null ? Math.round(v.pickup.lon * 100) / 100 : null; } }
      var d = currentDispatch(db, r);
      v.dispatch = d ? clone(d) : null;
      return v;
    }
    function viewStaff(actor, s) {
      var v = clone(s);
      if (!can(actor, "staff.sensitive")) { v.phone = maskPhone(v.phone); if (v.licenceNo) v.licenceNo = v.licenceNo.slice(0, 4) + "•••••••••" + v.licenceNo.slice(-2); v.masked = true; }
      return v;
    }

    /* ---------- validation ---------- */
    function validateRequestInput(db, d, partial) {
      var f = {}, o = {};
      function txt(key, max, label, required) {
        if (partial && !(key in d)) return;
        var v = cleanText(d[key], max);
        if (v === null) f[key] = label + " must be " + max + " characters or fewer.";
        else if (required && !v) f[key] = label + " is required.";
        else o[key] = v;
      }
      txt("patientName", 100, "Patient name", false);
      if (!partial || "patientAge" in d) {
        var ag = str(d.patientAge);
        if (ag === "") o.patientAge = null;
        else if (!/^\d{1,3}$/.test(ag) || +ag > 120) f.patientAge = "Age must be a whole number from 0 to 120.";
        else o.patientAge = +ag;
      }
      if (!partial || "contact" in d) {
        var ph = normPhone(d.contact);
        if (ph === "") f.contact = "Contact number is required.";
        else if (ph === null) f.contact = "Enter a valid Indian mobile (10 digits, starting 6–9) or landline with STD code.";
        else o.contact = ph;
      }
      if (!partial || "category" in d) { if (!inList(d.category, keysOf(CATEGORIES))) f.category = "Choose an emergency category."; else o.category = d.category; }
      if (!partial || "priority" in d) { if (!inList(d.priority, keysOf(PRIORITIES))) f.priority = "Choose a priority."; else o.priority = d.priority; }
      if (!partial || "patients" in d) {
        var n = str(d.patients === undefined ? "1" : d.patients);
        if (!/^\d{1,2}$/.test(n) || +n < 1 || +n > 50) f.patients = "Number of patients must be from 1 to 50."; else o.patients = +n;
      }
      txt("info", 1000, "Additional information", false);
      if (!partial || "source" in d) { var src = str(d.source) || "108 call"; if (!inList(src, SOURCES)) f.source = "Choose a valid request source."; else o.source = src; }
      if (!partial || "destHospitalId" in d) {
        var hid = str(d.destHospitalId);
        if (hid) { var h = find(db.hospitals, hid); if (!h || h.archived) f.destHospitalId = "Destination hospital not found."; else o.destHospitalId = hid; }
        else o.destHospitalId = "";
      }
      // pickup
      var p = d.pickup || {}, po = {}, pf = {};
      if (!partial || d.pickup) {
        var addr = cleanText(p.address, 300);
        if (addr === null) pf.address = "Pickup address must be 300 characters or fewer.";
        else if (addr.length < 5) pf.address = "Pickup address is required (at least 5 characters).";
        else po.address = addr;
        var lm = cleanText(p.landmark, 150); if (lm === null) pf.landmark = "Landmark must be 150 characters or fewer."; else po.landmark = lm;
        var city = cleanText(p.city, 80); if (city === null) pf.city = "City / village must be 80 characters or fewer."; else po.city = city;
        var dist = cleanText(p.district, 80); if (dist === null) pf.district = "District must be 80 characters or fewer."; else if (!dist) pf.district = "District is required."; else po.district = dist;
        var st = str(p.state); if (!st) pf.state = "State is required."; else if (!inList(st, STATES)) pf.state = "Choose a valid state."; else po.state = st;
        var pin = normPin(p.pin); if (pin === null) pf.pin = "PIN code must be 6 digits and cannot start with 0."; else po.pin = pin;
        var hasLat = str(p.lat) !== "", hasLon = str(p.lon) !== "";
        if (hasLat || hasLon) {
          if (!p.gpsConsent) pf.gps = "GPS coordinates can be stored only with the caller's consent.";
          else if (!hasLat || !hasLon) pf.gps = "Give both latitude and longitude, or neither.";
          else {
            var la = Number(p.lat), lo = Number(p.lon), sa = db.settings.serviceArea;
            if (!isFinite(la) || !isFinite(lo) || la < -90 || la > 90 || lo < -180 || lo > 180) pf.gps = "Coordinates are invalid (latitude −90 to 90, longitude −180 to 180).";
            else if (la < sa.latMin || la > sa.latMax || lo < sa.lonMin || lo > sa.lonMax) pf.gps = "Coordinates are outside the service area (India).";
            else { po.lat = Math.round(la * 1e6) / 1e6; po.lon = Math.round(lo * 1e6) / 1e6; po.gpsConsent = true; }
          }
        } else { po.lat = null; po.lon = null; po.gpsConsent = !!p.gpsConsent; }
        Object.keys(pf).forEach(function (k) { f["pickup." + k] = pf[k]; });
        o.pickup = po;
      }
      if (Object.keys(f).length) throw vErr(f);
      return o;
    }
    function normAddr(s) { return String(s || "").toLowerCase().replace(/[^a-z0-9\u0900-\u097F]+/g, " ").trim(); }
    function findDuplicates(db, o, excludeId) {
      var win = (db.settings.dupWindowMin || 30) * 60000, t = now();
      return db.requests.filter(function (r) {
        if (r.id === excludeId || r.status === "CANCELLED" || t - r.createdAt > win) return false;
        var sameCaller = o.contact && r.contact === o.contact;
        var sameAddr = o.pickup && r.pickup && normAddr(r.pickup.address) === normAddr(o.pickup.address) && normAddr(r.pickup.district) === normAddr(o.pickup.district);
        return sameCaller || sameAddr;
      }).map(function (r) { return r.id; });
    }
    function pushTimeline(r, status, at, actor, note, dispatchId) {
      r.timeline.push({ status: status, at: at, by: actor ? (actor.name || roleLabel(actor.role)) : "system", role: actor ? actor.role : "system", note: note || "", dispatchId: dispatchId || null });
    }
    function lastTime(r) { return r.timeline.length ? r.timeline[r.timeline.length - 1].at : r.createdAt; }
    /* timestamps must follow a logical sequence and not be in the future */
    function stageTime(r, at) {
      var t = now(), last = lastTime(r);
      if (at == null || at === "") return Math.max(t, last);
      var v = typeof at === "number" ? at : Date.parse(at);
      if (!isFinite(v)) throw vErr({ at: "The time entered is not valid." });
      if (v > t + 60000) throw vErr({ at: "The time cannot be in the future." });
      if (v < last) throw vErr({ at: "The time cannot be earlier than the previous step (" + new Date(last).toLocaleString("en-IN") + ")." });
      return v;
    }

    /* ================================================================ */
    /* Public API                                                        */
    /* ================================================================ */
    var api = {};
    api.version = VERSION;
    api.health = function () { return { recovered: health.recovered, lastError: health.lastError ? health.lastError.message : null, adapter: adapter.kind, bytes: adapter.bytes ? adapter.bytes() : null }; };
    api.subscribe = function (fn) { listeners.push(fn); return function () { listeners = listeners.filter(function (x) { return x !== fn; }); }; };
    api.notifyExternalChange = function () { cache.raw = undefined; emit({ type: "external" }); };
    api.settings = function () { return clone(read().settings); };
    api.ack = function () { health.recovered = false; };

    /* ---------------- requests ---------------- */
    api.createRequest = function (actor, data, o2) {
      need(actor, "request.create"); o2 = o2 || {};
      return transact(function (db) {
        if (o2.clientToken && db.tokens[o2.clientToken]) { var ex = find(db.requests, db.tokens[o2.clientToken]); if (ex) return { request: viewRequest(db, actor, ex), replayed: true }; }
        if (data && data.externalRef) { var dupX = db.requests.filter(function (r) { return r.externalRef === data.externalRef; })[0]; if (dupX) return { request: viewRequest(db, actor, dupX), replayed: true }; }
        var o = validateRequestInput(db, data || {}, false);
        var dups = findDuplicates(db, o);
        if (dups.length && !o2.confirmDuplicate) throw AmbError("DUPLICATE", "Possible duplicate of " + dups.join(", ") + ". Review it, or confirm this is a separate emergency.", { matches: dups });
        var t = now();
        var r = {
          id: nextId(db, "ER", 4, true), createdAt: t, createdBy: actor.name || roleLabel(actor.role),
          patientName: o.patientName, patientAge: o.patientAge, contact: o.contact, category: o.category, priority: o.priority,
          pickup: o.pickup, destHospitalId: o.destHospitalId, patients: o.patients, info: o.info, source: o.source,
          externalRef: data.externalRef ? cleanText(data.externalRef, 120) : "", status: "PENDING", timeline: [], times: { createdAt: t },
          dispatchId: null, dispatchIds: [], escalations: [], possibleDuplicateOf: dups, hospitalConfirm: null, handover: null, edits: 0
        };
        pushTimeline(r, "PENDING", t, actor, "Request registered (" + o.source + ")" + (dups.length ? " — caller confirmed separate emergency; similar to " + dups.join(", ") : ""));
        db.requests.push(r);
        if (o2.clientToken) db.tokens[o2.clientToken] = r.id;
        audit(db, actor, "request.create", "request", r.id, { priority: r.priority, category: r.category, duplicates: dups });
        return { request: viewRequest(db, actor, r), replayed: false };
      });
    };
    api.updateRequest = function (actor, id, patch) {
      need(actor, "request.edit");
      return transact(function (db) {
        var r = must(db, "requests", id, "Request");
        if (inList(r.status, TERMINAL_REQ)) throw rule("A " + REQ_STATUS[r.status].toLowerCase() + " request cannot be edited.");
        var allowed = ["patientName", "patientAge", "contact", "category", "priority", "patients", "info", "pickup"], p = {};
        Object.keys(patch || {}).forEach(function (k) { if (inList(k, allowed)) p[k] = patch[k]; else throw rule("Field '" + k + "' cannot be edited."); });
        if (p.pickup && !inList(r.status, ["PENDING", "DISPATCHED", "EN_ROUTE"])) throw rule("Pickup location cannot change after the crew has reached the patient.");
        if (p.pickup) p.pickup = Object.assign({}, r.pickup, p.pickup);
        var o = validateRequestInput(db, p, true), changed = {};
        Object.keys(o).forEach(function (k) { if (JSON.stringify(r[k]) !== JSON.stringify(o[k])) { changed[k] = { from: r[k], to: o[k] }; r[k] = o[k]; } });
        if (!Object.keys(changed).length) return viewRequest(db, actor, r);
        r.edits++;
        audit(db, actor, "request.edit", "request", r.id, { changed: Object.keys(changed), before: Object.keys(changed).reduce(function (a, k) { a[k] = changed[k].from; return a; }, {}) });
        return viewRequest(db, actor, r);
      });
    };
    api.cancelRequest = function (actor, id, reason) {
      need(actor, "request.cancel");
      return transact(function (db) {
        var r = must(db, "requests", id, "Request"), why = cleanText(reason, 300);
        if (!why || why.length < 5) throw vErr({ reason: "A cancellation reason (at least 5 characters) is required." });
        if (inList(r.status, TERMINAL_REQ)) throw rule("This request is already " + REQ_STATUS[r.status].toLowerCase() + ".");
        if (!inList(r.status, ["PENDING", "DISPATCHED", "EN_ROUTE", "AT_SCENE"])) throw rule("The patient is already in the ambulance. Complete the trip instead of cancelling.");
        var t = now(), d = currentDispatch(db, r);
        if (d && d.status === "ACTIVE") {
          d.status = "CANCELLED"; d.endedAt = t; d.endReason = "Request cancelled: " + why;
          var a = find(db.ambulances, d.ambulanceId); if (a) a.status = r.status === "DISPATCHED" ? "AVAILABLE" : "RETURNING";
        }
        r.status = "CANCELLED"; r.cancel = { reason: why, at: t, by: actor.name || roleLabel(actor.role) }; r.times.cancelledAt = t;
        pushTimeline(r, "CANCELLED", t, actor, why);
        audit(db, actor, "request.cancel", "request", r.id, { reason: why });
        return viewRequest(db, actor, r);
      });
    };
    api.markDuplicate = function (actor, id, ofId) {
      need(actor, "request.cancel");
      if (id === ofId) throw rule("A request cannot be a duplicate of itself.");
      return transact(function (db) {
        var r = must(db, "requests", id, "Request"); must(db, "requests", ofId, "Original request");
        if (r.status !== "PENDING") throw rule("Only a pending request can be merged as a duplicate.");
        var t = now(); r.status = "CANCELLED"; r.duplicateOf = ofId; r.cancel = { reason: "Duplicate of " + ofId, at: t, by: actor.name || roleLabel(actor.role) }; r.times.cancelledAt = t;
        pushTimeline(r, "CANCELLED", t, actor, "Duplicate of " + ofId);
        audit(db, actor, "request.duplicate", "request", r.id, { of: ofId });
        return viewRequest(db, actor, r);
      });
    };
    api.escalateRequest = function (actor, id, reason) {
      need(actor, "request.escalate");
      return transact(function (db) {
        var r = must(db, "requests", id, "Request"), why = cleanText(reason, 300);
        if (!why || why.length < 5) throw vErr({ reason: "An escalation reason (at least 5 characters) is required." });
        if (inList(r.status, TERMINAL_REQ)) throw rule("A closed request cannot be escalated.");
        var from = r.priority, idx = prioRank(from), to = idx > 1 ? PRIORITIES[idx - 2][0] : from, t = now();
        r.priority = to; r.escalations.push({ at: t, from: from, to: to, reason: why, by: actor.name || roleLabel(actor.role), supervisor: from === "CRITICAL" });
        pushTimeline(r, r.status, t, actor, "Escalated " + labelOf(PRIORITIES, from) + " → " + labelOf(PRIORITIES, to) + (from === "CRITICAL" ? " (supervisor alerted)" : "") + ": " + why);
        audit(db, actor, "request.escalate", "request", r.id, { from: from, to: to, reason: why });
        return viewRequest(db, actor, r);
      });
    };
    api.listRequests = function (actor, f) {
      f = f || {}; var db = read(), q = str(f.q).toLowerCase();
      var list = db.requests.filter(function (r) {
        if (!canSeeRequest(db, actor, r)) return false;
        if (f.status) { if (f.status === "ACTIVE" ? !inList(r.status, ACTIVE_REQ) : f.status === "OPEN" ? inList(r.status, TERMINAL_REQ) : r.status !== f.status) return false; }
        if (f.priority && r.priority !== f.priority) return false;
        if (f.category && r.category !== f.category) return false;
        if (f.district && normAddr(r.pickup.district) !== normAddr(f.district)) return false;
        if (f.from && r.createdAt < Date.parse(f.from + "T00:00:00")) return false;
        if (f.to && r.createdAt > Date.parse(f.to + "T23:59:59.999")) return false;
        if (f.ambulanceId) { var hit = db.dispatches.some(function (d) { return d.requestId === r.id && d.ambulanceId === f.ambulanceId; }); if (!hit) return false; }
        if (q) { var hay = (r.id + " " + r.patientName + " " + r.contact + " " + r.pickup.address + " " + r.pickup.landmark + " " + r.pickup.city + " " + r.pickup.district + " " + r.pickup.pin).toLowerCase(); if (hay.indexOf(q) < 0) return false; }
        return true;
      });
      var sort = f.sort || "queue";
      list.sort(sort === "queue" ? function (a, b) { var at = inList(a.status, TERMINAL_REQ) ? 1 : 0, bt = inList(b.status, TERMINAL_REQ) ? 1 : 0; return at - bt || (a.status === "PENDING" ? 0 : 1) - (b.status === "PENDING" ? 0 : 1) || prioRank(a.priority) - prioRank(b.priority) || a.createdAt - b.createdAt; } : function (a, b) { return b.createdAt - a.createdAt; });
      return list.map(function (r) { return viewRequest(db, actor, r); });
    };
    api.getRequest = function (actor, id) {
      var db = read(), r = find(db.requests, id);
      if (!r) throw notFound("Request " + str(id));
      if (!canSeeRequest(db, actor, r)) throw deny("You are not allowed to view this request.");
      var v = viewRequest(db, actor, r);
      v.dispatchHistory = db.dispatches.filter(function (d) { return d.requestId === r.id; }).map(clone);
      return v;
    };

    /* ---------------- dispatch ---------------- */
    api.eligibleAmbulances = function (actor) {
      need(actor, "dispatch.assign"); var db = read(), t = now();
      return db.ambulances.filter(function (a) { return !a.archived; }).map(function (a) { var e = ambEligibility(db, a, t); return { id: a.id, regNo: a.regNo, type: a.type, base: a.base, district: a.district, status: a.status, homeDriverId: a.homeDriverId, homeEmtId: a.homeEmtId, ok: e.ok, reasons: e.reasons, serviceOverdue: dateExpired(a.nextServiceDue, t) }; });
    };
    api.eligibleStaff = function (actor, kind) {
      need(actor, "dispatch.assign"); var db = read(), t = now();
      return db.staff.filter(function (s) { return s.kind === kind && !s.archived; }).map(function (s) { var e = staffEligibility(db, s, kind, t); return { id: s.id, name: s.name, ok: e.ok, reasons: e.reasons }; });
    };
    function checkCrew(db, ambId, drvId, emtId, t) {
      var a = must(db, "ambulances", ambId, "Ambulance");
      var ea = ambEligibility(db, a, t); if (!ea.ok) throw rule("Ambulance " + a.regNo + " cannot be dispatched: " + ea.reasons.join(", ") + ".");
      var drv = find(db.staff, drvId), ed = staffEligibility(db, drv, "DRIVER", t);
      if (!drv) throw vErr({ driverId: "Choose a driver." });
      if (!ed.ok) throw rule("Driver " + drv.name + " cannot be assigned: " + ed.reasons.join(", ") + ".");
      var emt = null;
      if (emtId) { emt = find(db.staff, emtId); var ee = staffEligibility(db, emt, "EMT", t); if (!emt) throw vErr({ emtId: "EMT not found." }); if (!ee.ok) throw rule("EMT " + emt.name + " cannot be assigned: " + ee.reasons.join(", ") + "."); }
      else if (a.type !== "Patient Transport Vehicle") throw vErr({ emtId: "An EMT is required for " + a.type + " ambulances." });
      return { a: a, drv: drv, emt: emt };
    }
    function startDispatch(db, actor, r, c, t, note) {
      var d = { id: nextId(db, "DSP", 6), requestId: r.id, ambulanceId: c.a.id, regNo: c.a.regNo, driverId: c.drv.id, driverName: c.drv.name, emtId: c.emt ? c.emt.id : "", emtName: c.emt ? c.emt.name : "", status: "ACTIVE", times: { dispatchedAt: t }, by: actor.name || roleLabel(actor.role), note: note || "" };
      db.dispatches.push(d); r.dispatchId = d.id; r.dispatchIds.push(d.id);
      c.a.status = "ASSIGNED"; r.needsReassignment = false;
      r.status = "DISPATCHED"; r.times.dispatchedAt = t; if (!r.times.firstDispatchedAt) r.times.firstDispatchedAt = t;
      ["enRouteAt", "atSceneAt", "pickupAt", "departAt", "hospitalAt"].forEach(function (k) { if (r.times[k]) { r.times["prev_" + k] = r.times[k]; delete r.times[k]; } });
      return d;
    }
    api.dispatch = function (actor, requestId, sel) {
      need(actor, "dispatch.assign"); sel = sel || {};
      return transact(function (db) {
        var r = must(db, "requests", requestId, "Request");
        if (r.status !== "PENDING") throw rule("Only a pending request can be dispatched (current status: " + REQ_STATUS[r.status] + ").");
        if (!str(sel.ambulanceId)) throw vErr({ ambulanceId: "Choose an ambulance." });
        var t = stageTime(r, sel.at), c = checkCrew(db, sel.ambulanceId, sel.driverId, sel.emtId, t);
        var d = startDispatch(db, actor, r, c, t, sel.note);
        pushTimeline(r, "DISPATCHED", t, actor, "Dispatched " + c.a.regNo + " · driver " + c.drv.name + (c.emt ? " · EMT " + c.emt.name : ""), d.id);
        audit(db, actor, "dispatch.assign", "request", r.id, { dispatchId: d.id, ambulanceId: c.a.id, driverId: c.drv.id, emtId: d.emtId });
        return viewRequest(db, actor, r);
      });
    };
    api.reassign = function (actor, requestId, sel) {
      need(actor, "dispatch.reassign"); sel = sel || {};
      return transact(function (db) {
        var r = must(db, "requests", requestId, "Request"), why = cleanText(sel.reason, 300);
        if (!why || why.length < 5) throw vErr({ reason: "A reassignment reason (at least 5 characters) is required." });
        if (!inList(r.status, ["DISPATCHED", "EN_ROUTE", "AT_SCENE", "PATIENT_ONBOARD", "TRANSPORTING"])) throw rule("Reassignment is not possible when the request is " + REQ_STATUS[r.status].toLowerCase() + ".");
        var old = currentDispatch(db, r);
        if (old && old.status === "ACTIVE" && old.ambulanceId === sel.ambulanceId) throw rule("Choose a different ambulance for reassignment.");
        var t = stageTime(r, sel.at);
        if (old && old.status === "ACTIVE") {
          old.status = "REASSIGNED"; old.endedAt = t; old.endReason = why;
          var oa = find(db.ambulances, old.ambulanceId);
          var prevSt = inList(sel.previousAmbulanceStatus, ["AVAILABLE", "RETURNING", "MAINTENANCE", "OUT_OF_SERVICE"]) ? sel.previousAmbulanceStatus : "RETURNING";
          if (oa) oa.status = prevSt;
        }
        var c = checkCrew(db, sel.ambulanceId, sel.driverId, sel.emtId, t);
        var wasOnboard = inList(r.status, ["PATIENT_ONBOARD", "TRANSPORTING"]);
        var d = startDispatch(db, actor, r, c, t, "Reassigned: " + why);
        if (wasOnboard) r.transfer = true;
        pushTimeline(r, "DISPATCHED", t, actor, "Reassigned from " + (old ? old.regNo : "—") + " to " + c.a.regNo + ": " + why, d.id);
        audit(db, actor, "dispatch.reassign", "request", r.id, { fromDispatch: old ? old.id : null, fromAmbulance: old ? old.ambulanceId : null, toDispatch: d.id, toAmbulance: c.a.id, reason: why });
        return viewRequest(db, actor, r);
      });
    };
    api.cancelDispatch = function (actor, requestId, reason) {
      need(actor, "dispatch.cancel");
      return transact(function (db) {
        var r = must(db, "requests", requestId, "Request"), why = cleanText(reason, 300);
        if (!why || why.length < 5) throw vErr({ reason: "A reason (at least 5 characters) is required to cancel the dispatch." });
        if (!inList(r.status, ["DISPATCHED", "EN_ROUTE"])) throw rule("A dispatch can be withdrawn only before the crew reaches the patient.");
        var d = currentDispatch(db, r), t = stageTime(r);
        if (d && d.status === "ACTIVE") { d.status = "CANCELLED"; d.endedAt = t; d.endReason = why; var a = find(db.ambulances, d.ambulanceId); if (a) a.status = r.status === "DISPATCHED" ? "AVAILABLE" : "RETURNING"; }
        r.status = "PENDING"; r.dispatchId = null;
        pushTimeline(r, "PENDING", t, actor, "Dispatch withdrawn: " + why, d ? d.id : null);
        audit(db, actor, "dispatch.cancel", "request", r.id, { dispatchId: d ? d.id : null, reason: why });
        return viewRequest(db, actor, r);
      });
    };
    function crewCheck(db, actor, d, roleKind) {
      if (actor.role === "driver" && (!d || d.driverId !== actor.staffId)) throw deny("You can update only trips assigned to you.");
      if (actor.role === "emt" && (!d || d.emtId !== actor.staffId)) throw deny("You can update only trips assigned to you.");
    }
    api.advanceTrip = function (actor, requestId, stage, o2) {
      need(actor, "trip.update"); o2 = o2 || {};
      var S = STAGES[stage]; if (!S) throw rule("Unknown trip stage.");
      return transact(function (db) {
        var r = must(db, "requests", requestId, "Request"), d = currentDispatch(db, r);
        crewCheck(db, actor, d);
        if (!inList(r.status, S.from)) throw rule("Invalid status change: " + REQ_STATUS[r.status] + " → " + REQ_STATUS[stage] + ".");
        if (!d || d.status !== "ACTIVE") throw rule("No active dispatch for this request.");
        if (stage === "TRANSPORTING" && !r.destHospitalId) throw rule("Choose the destination hospital before leaving for hospital.");
        var t = stageTime(r, o2.at);
        r.status = stage; r.times[S.time] = t; d.times[S.time] = t;
        if (stage === "AT_SCENE" && !r.times.firstAtSceneAt) r.times.firstAtSceneAt = t;
        var a = find(db.ambulances, d.ambulanceId); if (a) a.status = S.amb;
        pushTimeline(r, stage, t, actor, S.label + (o2.note ? ": " + cleanText(o2.note, 300) : ""), d.id);
        audit(db, actor, "trip." + stage.toLowerCase(), "request", r.id, { dispatchId: d.id, at: t });
        return viewRequest(db, actor, r);
      });
    };
    api.completeRequest = function (actor, requestId, o2) {
      need(actor, "request.complete"); o2 = o2 || {};
      return transact(function (db) {
        var r = must(db, "requests", requestId, "Request"), d = currentDispatch(db, r);
        if (r.status === "COMPLETED") throw rule("This request is already completed.");
        var outcome = "Handed over at hospital";
        if (r.status === "AT_SCENE") { if (!inList(o2.outcome, SCENE_OUTCOMES)) throw vErr({ outcome: "At the pickup location, choose an outcome: " + SCENE_OUTCOMES.join(", ") + "." }); outcome = o2.outcome; }
        else if (r.status !== "AT_HOSPITAL") throw rule("Invalid status change: " + REQ_STATUS[r.status] + " → Completed.");
        var t = stageTime(r, o2.at);
        r.status = "COMPLETED"; r.outcome = outcome; r.times.completedAt = t;
        if (d && d.status === "ACTIVE") { d.status = "COMPLETED"; d.times.completedAt = t; d.endedAt = t; var a = find(db.ambulances, d.ambulanceId); if (a) a.status = "RETURNING"; }
        pushTimeline(r, "COMPLETED", t, actor, outcome + (o2.note ? ": " + cleanText(o2.note, 300) : ""), d ? d.id : null);
        audit(db, actor, "request.complete", "request", r.id, { outcome: outcome });
        return viewRequest(db, actor, r);
      });
    };
    api.changeDestination = function (actor, requestId, hospitalId, reason) {
      need(actor, "dest.change");
      return transact(function (db) {
        var r = must(db, "requests", requestId, "Request"), h = must(db, "hospitals", hospitalId, "Hospital");
        if (h.archived) throw rule("This hospital is archived.");
        if (inList(r.status, TERMINAL_REQ) || r.status === "AT_HOSPITAL") throw rule("The destination cannot change now (" + REQ_STATUS[r.status] + ").");
        if (r.destHospitalId === hospitalId) throw rule("This hospital is already the destination.");
        var why = cleanText(reason, 300);
        if (r.destHospitalId && (!why || why.length < 5)) throw vErr({ reason: "A reason (at least 5 characters) is required to change the destination." });
        var from = r.destHospitalId; r.destHospitalId = hospitalId; r.hospitalConfirm = null;
        pushTimeline(r, r.status, Math.max(now(), lastTime(r)), actor, (from ? "Destination changed to " : "Destination set: ") + h.name + (why ? " — " + why : ""));
        audit(db, actor, "request.destination", "request", r.id, { from: from, to: hospitalId, reason: why });
        return viewRequest(db, actor, r);
      });
    };
    api.hospitalConfirm = function (actor, requestId, o2) {
      need(actor, "hospital.confirm"); o2 = o2 || {};
      return transact(function (db) {
        var r = must(db, "requests", requestId, "Request");
        if (actor.role === "hospital" && r.destHospitalId !== actor.hospitalId) throw deny("This patient is not coming to your hospital.");
        if (!r.destHospitalId) throw rule("No destination hospital is set.");
        if (r.status === "CANCELLED") throw rule("This request was cancelled.");
        var dec = o2.decision === "DECLINED" ? "DECLINED" : "ACCEPTED", who = cleanText(o2.confirmedBy, 100), note = cleanText(o2.note, 300);
        if (!who) throw vErr({ confirmedBy: "Name of the person confirming is required." });
        if (note === null) throw vErr({ note: "Note must be 300 characters or fewer." });
        if (dec === "DECLINED" && (!note || note.length < 5)) throw vErr({ note: "Give the reason for declining (at least 5 characters)." });
        var t = now();
        r.hospitalConfirm = { decision: dec, by: who, note: note, at: t, hospitalId: r.destHospitalId, role: actor.role };
        pushTimeline(r, r.status, Math.max(t, lastTime(r)), actor, "Receiving hospital " + (dec === "ACCEPTED" ? "confirmed" : "DECLINED") + " (" + who + ")" + (note ? ": " + note : ""));
        audit(db, actor, "hospital.confirm", "request", r.id, { decision: dec });
        return viewRequest(db, actor, r);
      });
    };
    api.recordHandover = function (actor, requestId, o2) {
      need(actor, "trip.handover"); o2 = o2 || {};
      return transact(function (db) {
        var r = must(db, "requests", requestId, "Request"), d = currentDispatch(db, r);
        crewCheck(db, actor, d);
        if (!inList(r.status, ["PATIENT_ONBOARD", "TRANSPORTING", "AT_HOSPITAL", "COMPLETED"])) throw rule("A clinical handover can be recorded only after patient pickup.");
        var note = cleanText(o2.note, 1000), rec = cleanText(o2.receivedBy, 100);
        if (!note || note.length < 5) throw vErr({ note: "Handover note (at least 5 characters, max 1000) is required." });
        if (rec === null) throw vErr({ receivedBy: "Name is too long." });
        var t = now();
        r.handover = { note: note, receivedBy: rec, at: t, by: actor.name || roleLabel(actor.role) };
        audit(db, actor, "trip.handover", "request", r.id, {});
        return viewRequest(db, actor, r);
      });
    };

    /* ---------------- fleet ---------------- */
    function validateAmb(db, d, existing) {
      var f = {}, o = {};
      var reg = normReg(d.regNo);
      if (reg === "") f.regNo = "Vehicle registration number is required."; else if (reg === null) f.regNo = "Invalid registration number. Use the format MH 12 AB 1234 (valid state code) or 22 BH 1234 AA.";
      else { o.regNo = reg; var clash = db.ambulances.filter(function (a) { return a.regNo === reg && (!existing || a.id !== existing.id); })[0]; if (clash) f.regNo = "This registration number already belongs to " + clash.id + "."; }
      var types = AMB_TYPES.concat(db.settings.extraTypes || []);
      if (!inList(d.type, types)) f.type = "Choose an ambulance type."; else o.type = d.type;
      if (!inList(d.category, VEHICLE_CATEGORIES)) f.category = "Choose a vehicle category."; else o.category = d.category;
      [["model", 80, "Vehicle model", true], ["base", 120, "Assigned location", true], ["district", 80, "District", true]].forEach(function (x) { var v = cleanText(d[x[0]], x[1]); if (v === null) f[x[0]] = x[2] + " must be " + x[1] + " characters or fewer."; else if (x[3] && !v) f[x[0]] = x[2] + " is required."; else o[x[0]] = v; });
      if (!inList(d.state, STATES)) f.state = "Choose a valid state."; else o.state = d.state;
      ["lastService", "nextServiceDue", "insuranceValidUntil", "fitnessValidUntil", "registrationValidUntil"].forEach(function (k) { var v = parseDate(d[k]); if (v === null) f[k] = "Enter a valid date (YYYY-MM-DD)."; else o[k] = v; });
      if (o.lastService && o.lastService > ymd(now())) f.lastService = "Last service date cannot be in the future.";
      if (o.lastService && o.nextServiceDue && o.nextServiceDue < o.lastService) f.nextServiceDue = "Next service due must be after the last service date.";
      ["insuranceValidUntil", "fitnessValidUntil", "registrationValidUntil"].forEach(function (k) { if (!o[k] && !f[k]) f[k] = "This validity date is required."; });
      o.equipment = {}; EQUIPMENT.forEach(function (e) { o.equipment[e[0]] = !!(d.equipment && d.equipment[e[0]]); });
      ["homeDriverId", "homeEmtId"].forEach(function (k, i) { var v = str(d[k]); if (v) { var s = find(db.staff, v); if (!s || s.archived || s.kind !== (i ? "EMT" : "DRIVER")) f[k] = (i ? "EMT" : "Driver") + " not found."; } o[k] = v; });
      if (Object.keys(f).length) throw vErr(f);
      return o;
    }
    api.addAmbulance = function (actor, d) {
      need(actor, "fleet.manage");
      return transact(function (db) {
        var o = validateAmb(db, d || {}, null), a = Object.assign({ id: nextId(db, "AMB", 4), status: "AVAILABLE", archived: false, createdAt: now(), location: null, training: !!(d && d.training) }, o);
        db.ambulances.push(a); audit(db, actor, "fleet.add", "ambulance", a.id, { regNo: a.regNo }); return clone(a);
      });
    };
    api.updateAmbulance = function (actor, id, d) {
      need(actor, "fleet.manage");
      return transact(function (db) {
        var a = must(db, "ambulances", id, "Ambulance"); if (a.archived) throw rule("An archived ambulance cannot be edited.");
        var o = validateAmb(db, Object.assign({}, a, d || {}), a), before = clone(a);
        Object.assign(a, o); audit(db, actor, "fleet.edit", "ambulance", a.id, { before: before }); return clone(a);
      });
    };
    api.setAmbulanceStatus = function (actor, id, status, reason) {
      need(actor, "fleet.status");
      return transact(function (db) {
        var a = must(db, "ambulances", id, "Ambulance"), why = cleanText(reason, 300) || "";
        if (a.archived) throw rule("This ambulance is archived.");
        if (!inList(status, ["AVAILABLE", "MAINTENANCE", "OUT_OF_SERVICE"])) throw rule("Trip statuses are set only through the dispatch workflow.");
        if (activeDispatchOfAmb(db, a.id)) throw rule("This ambulance is on an active emergency. Use 'Report breakdown' to take it off the road.");
        if (status === a.status) throw rule("The ambulance is already " + AMB_STATUS[status].toLowerCase() + ".");
        if (status === "AVAILABLE" && !inList(a.status, ["MAINTENANCE", "OUT_OF_SERVICE", "RETURNING"])) throw rule("Invalid status change.");
        if (status === "AVAILABLE") { var iss = ambDocIssues(a, now()); if (iss.length) throw rule("Cannot return to service: " + iss.join(", ") + ". Update the documents first."); }
        if (status !== "AVAILABLE" && why.length < 5) throw vErr({ reason: "Give a reason (at least 5 characters)." });
        var from = a.status, t = now(); a.status = status;
        var open = db.maintenance.filter(function (m) { return m.ambulanceId === a.id && !m.closedAt; })[0];
        if (status === "AVAILABLE" && open) { open.closedAt = t; open.closedBy = actor.name || roleLabel(actor.role); if (open.type !== "Breakdown repair") a.lastService = ymd(t); }
        if (status !== "AVAILABLE" && !open) db.maintenance.push({ id: nextId(db, "MNT", 5), ambulanceId: a.id, regNo: a.regNo, type: status === "MAINTENANCE" ? "Scheduled service" : "Out of service", openedAt: t, reason: why, by: actor.name || roleLabel(actor.role) });
        audit(db, actor, "fleet.status", "ambulance", a.id, { from: from, to: status, reason: why }); return clone(a);
      });
    };
    api.releaseAmbulance = function (actor, id) { // step 14: RETURNING → AVAILABLE after the trip is closed
      need(actor, "fleet.release");
      return transact(function (db) {
        var a = must(db, "ambulances", id, "Ambulance");
        if (actor.role === "driver") { var mine = db.dispatches.filter(function (d) { return d.ambulanceId === a.id && d.driverId === actor.staffId; }).length; if (!mine) throw deny("You can release only an ambulance you drove."); }
        if (a.status !== "RETURNING") throw rule("Only a returning ambulance can be marked available.");
        if (activeDispatchOfAmb(db, a.id)) throw rule("This ambulance still has an active dispatch.");
        var iss = ambDocIssues(a, now()); if (iss.length) throw rule("Cannot return to service: " + iss.join(", ") + ".");
        a.status = "AVAILABLE"; audit(db, actor, "fleet.release", "ambulance", a.id, {}); return clone(a);
      });
    };
    api.reportBreakdown = function (actor, id, reason, o2) {
      need(actor, "fleet.breakdown"); o2 = o2 || {};
      return transact(function (db) {
        var a = must(db, "ambulances", id, "Ambulance"), why = cleanText(reason, 300);
        if (!why || why.length < 5) throw vErr({ reason: "Describe the breakdown (at least 5 characters)." });
        if (inList(a.status, ["MAINTENANCE", "OUT_OF_SERVICE"])) throw rule("This ambulance is already off the road.");
        var d = activeDispatchOfAmb(db, a.id), t = now(), affected = null;
        if (actor.role === "driver" && (!d || d.driverId !== actor.staffId)) throw deny("You can report a breakdown only for your active trip.");
        if (d) {
          var r = find(db.requests, d.requestId);
          d.status = "BROKEN_DOWN"; d.endedAt = t; d.endReason = "Breakdown: " + why;
          if (r) { r.needsReassignment = true; affected = r.id;
            if (inList(r.status, ["DISPATCHED", "EN_ROUTE"])) { r.status = "PENDING"; r.dispatchId = null; }
            pushTimeline(r, r.status, Math.max(t, lastTime(r)), actor, "Ambulance " + a.regNo + " broke down: " + why + ". Reassignment needed.", d.id);
          }
        }
        a.status = o2.outOfService ? "OUT_OF_SERVICE" : "MAINTENANCE";
        db.maintenance.push({ id: nextId(db, "MNT", 5), ambulanceId: a.id, regNo: a.regNo, type: "Breakdown repair", openedAt: t, reason: why, by: actor.name || roleLabel(actor.role), requestId: affected });
        audit(db, actor, "fleet.breakdown", "ambulance", a.id, { reason: why, request: affected });
        return { ambulance: clone(a), affectedRequest: affected };
      });
    };
    api.archiveAmbulance = function (actor, id, reason) {
      need(actor, "fleet.manage");
      return transact(function (db) {
        var a = must(db, "ambulances", id, "Ambulance");
        if (activeDispatchOfAmb(db, a.id)) throw rule("An ambulance on an active emergency cannot be removed.");
        if (a.archived) throw rule("Already archived.");
        a.archived = true; a.archivedAt = now(); a.archiveReason = cleanText(reason, 300) || "";
        audit(db, actor, "fleet.archive", "ambulance", a.id, { reason: a.archiveReason }); return clone(a);
      });
    };
    api.listAmbulances = function (actor, f) {
      need(actor, "fleet.view"); f = f || {}; var db = read(), t = now(), q = str(f.q).toLowerCase();
      return db.ambulances.filter(function (a) {
        if (!f.includeArchived && a.archived) return false;
        if (f.status && a.status !== f.status) return false;
        if (f.district && normAddr(a.district) !== normAddr(f.district)) return false;
        if (q && (a.id + " " + a.regNo + " " + a.base + " " + a.district + " " + a.model).toLowerCase().indexOf(q) < 0) return false;
        return true;
      }).map(function (a) {
        var v = clone(a), drv = find(db.staff, a.homeDriverId), emt = find(db.staff, a.homeEmtId), d = activeDispatchOfAmb(db, a.id);
        v.driver = drv ? viewStaff(actor, drv) : null; v.emt = emt ? viewStaff(actor, emt) : null;
        v.activeDispatch = d ? clone(d) : null; v.docIssues = ambDocIssues(a, t); v.serviceOverdue = dateExpired(a.nextServiceDue, t);
        v.dueSoon = ["nextServiceDue", "insuranceValidUntil", "fitnessValidUntil", "registrationValidUntil"].filter(function (k) { var n = daysUntil(a[k], t); return n != null && n >= 0 && n <= 30; });
        return v;
      });
    };
    api.updateLocation = function (actor, id, loc) {
      need(actor, "location.update"); loc = loc || {};
      return transact(function (db) {
        var a = must(db, "ambulances", id, "Ambulance");
        if (actor.role === "driver") { var d = activeDispatchOfAmb(db, a.id); if (!d || d.driverId !== actor.staffId) throw deny("You can update only your own ambulance's location."); }
        var la = Number(loc.lat), lo = Number(loc.lon);
        if (loc.lat == null || loc.lon == null || !isFinite(la) || !isFinite(lo) || la < -90 || la > 90 || lo < -180 || lo > 180) throw vErr({ location: "Invalid location coordinates." });
        if (!LOC_SOURCES[loc.source]) throw vErr({ source: "Location source must be stated (simulated, device, API or manual)." });
        var at = loc.at ? Number(loc.at) : now(); if (!isFinite(at) || at > now() + 60000) throw vErr({ at: "Location time is invalid." });
        a.location = { lat: Math.round(la * 1e6) / 1e6, lon: Math.round(lo * 1e6) / 1e6, at: at, source: loc.source };
        return clone(a.location);
      });
    };

    /* ---------------- staff ---------------- */
    function validateStaff(db, d, existing) {
      var f = {}, o = {};
      if (!existing) { if (!inList(d.kind, ["DRIVER", "EMT"])) f.kind = "Choose Driver or EMT."; else o.kind = d.kind; }
      var kind = existing ? existing.kind : d.kind;
      var nm = cleanText(d.name, 100); if (nm === null) f.name = "Name must be 100 characters or fewer."; else if (nm.length < 2) f.name = "Full name is required."; else o.name = nm;
      var ph = normPhone(d.phone); if (ph === "") f.phone = "Contact number is required."; else if (ph === null) f.phone = "Enter a valid Indian mobile or landline number."; else o.phone = ph;
      if (!inList(d.duty || "OFF_DUTY", Object.keys(DUTY))) f.duty = "Invalid duty status."; else o.duty = d.duty || "OFF_DUTY";
      var amb = str(d.assignedAmbulanceId); if (amb && !find(db.ambulances, amb)) f.assignedAmbulanceId = "Ambulance not found."; o.assignedAmbulanceId = amb;
      if (kind === "DRIVER") {
        var dl = normDL(d.licenceNo); if (dl === "") f.licenceNo = "Driving licence number is required."; else if (dl === null) f.licenceNo = "Invalid licence number (format: MH1220110012345)."; else { o.licenceNo = dl; var c = db.staff.filter(function (s) { return s.licenceNo === dl && (!existing || s.id !== existing.id); })[0]; if (c) f.licenceNo = "This licence number is already registered to " + c.id + "."; }
        var le = parseDate(d.licenceExpiry); if (!le) f.licenceExpiry = "Licence expiry date (YYYY-MM-DD) is required."; else o.licenceExpiry = le;
      } else if (kind === "EMT") {
        var ql = cleanText(d.qualification, 120); if (!ql) f.qualification = "Qualification is required (max 120 characters)."; else o.qualification = ql;
        var cv = parseDate(d.certValidUntil); if (!cv) f.certValidUntil = "Certification validity date (YYYY-MM-DD) is required."; else o.certValidUntil = cv;
      }
      if (Object.keys(f).length) throw vErr(f);
      return o;
    }
    api.addStaff = function (actor, d) {
      need(actor, "staff.manage");
      return transact(function (db) {
        var o = validateStaff(db, d || {}, null), s = Object.assign({ id: nextId(db, o.kind === "DRIVER" ? "DRV" : "EMT", 4), archived: false, createdAt: now(), training: !!(d && d.training) }, o);
        db.staff.push(s); audit(db, actor, "staff.add", "staff", s.id, { kind: s.kind }); return viewStaff(actor, s);
      });
    };
    api.updateStaff = function (actor, id, d) {
      need(actor, "staff.manage");
      return transact(function (db) {
        var s = must(db, "staff", id, "Staff member"); if (s.archived) throw rule("An archived staff record cannot be edited.");
        var o = validateStaff(db, Object.assign({}, s, d || {}), s), before = clone(s);
        if (o.duty !== "ON_DUTY" && activeDispatchOfStaff(db, s.id)) throw rule(s.name + " is on an active emergency and cannot go off duty now.");
        Object.assign(s, o); audit(db, actor, "staff.edit", "staff", s.id, { before: { duty: before.duty, phone: "(changed)" } }); return viewStaff(actor, s);
      });
    };
    api.setDuty = function (actor, id, duty) {
      need(actor, "staff.duty");
      return transact(function (db) {
        var s = must(db, "staff", id, "Staff member");
        if (!DUTY[duty]) throw rule("Invalid duty status.");
        if (s.archived) throw rule("This staff record is archived.");
        if (duty !== "ON_DUTY" && activeDispatchOfStaff(db, s.id)) throw rule(s.name + " is on an active emergency and cannot go off duty now.");
        var from = s.duty; s.duty = duty; audit(db, actor, "staff.duty", "staff", s.id, { from: from, to: duty }); return viewStaff(actor, s);
      });
    };
    api.archiveStaff = function (actor, id, reason) {
      need(actor, "staff.manage");
      return transact(function (db) {
        var s = must(db, "staff", id, "Staff member");
        if (activeDispatchOfStaff(db, s.id)) throw rule("A staff member on an active emergency cannot be removed.");
        s.archived = true; s.duty = "OFF_DUTY"; s.archivedAt = now(); s.archiveReason = cleanText(reason, 300) || "";
        audit(db, actor, "staff.archive", "staff", s.id, {}); return viewStaff(actor, s);
      });
    };
    api.listStaff = function (actor, f) {
      need(actor, "staff.view"); f = f || {}; var db = read(), t = now(), q = str(f.q).toLowerCase();
      return db.staff.filter(function (s) { return (f.includeArchived || !s.archived) && (!f.kind || s.kind === f.kind) && (!q || (s.id + " " + s.name).toLowerCase().indexOf(q) >= 0); }).map(function (s) {
        var v = viewStaff(actor, s), e = staffEligibility(db, s, s.kind, t), d = activeDispatchOfStaff(db, s.id);
        v.available = e.ok; v.unavailableReasons = e.reasons; v.activeDispatch = d ? { id: d.id, requestId: d.requestId, regNo: d.regNo } : null;
        v.trips = db.dispatches.filter(function (x) { return x.driverId === s.id || x.emtId === s.id; }).length;
        v.docExpired = s.kind === "DRIVER" ? dateExpired(s.licenceExpiry, t) : dateExpired(s.certValidUntil, t);
        return v;
      });
    };
    api.myAssignments = function (actor) {
      if (!actor || (actor.role !== "driver" && actor.role !== "emt")) return [];
      var db = read();
      return db.dispatches.filter(function (d) { return d.status === "ACTIVE" && (d.driverId === actor.staffId || d.emtId === actor.staffId); }).map(function (d) { return viewRequest(db, actor, find(db.requests, d.requestId)); });
    };

    /* ---------------- hospitals ---------------- */
    function validateHosp(db, d, existing) {
      var f = {}, o = {};
      [["name", 150, "Hospital name", true], ["address", 300, "Address", true], ["district", 80, "District", true], ["services", 300, "Services", false], ["regRef", 120, "Registry reference", false]].forEach(function (x) { var v = cleanText(d[x[0]], x[1]); if (v === null) f[x[0]] = x[2] + " must be " + x[1] + " characters or fewer."; else if (x[3] && !v) f[x[0]] = x[2] + " is required."; else o[x[0]] = v; });
      if (!inList(d.state, STATES)) f.state = "Choose a valid state."; else o.state = d.state;
      var ph = normPhone(d.phone); if (ph === null) f.phone = "Enter a valid emergency contact number, or leave blank."; else o.phone = ph;
      o.edStatus = inList(d.edStatus, ["UNKNOWN", "VERIFIED_OPEN", "VERIFIED_CLOSED"]) ? d.edStatus : "UNKNOWN";
      o.servicesVerified = !!d.servicesVerified;
      if (o.edStatus !== "UNKNOWN") { var vb = cleanText(d.verifiedBy, 100); if (!vb) f.verifiedBy = "Say who verified the emergency department status."; else { o.verifiedBy = vb; o.verifiedAt = now(); } }
      var hasLat = str(d.lat) !== "";
      if (hasLat) { var la = Number(d.lat), lo = Number(d.lon); if (!isFinite(la) || !isFinite(lo) || la < -90 || la > 90 || lo < -180 || lo > 180) f.lat = "Invalid coordinates."; else { o.lat = la; o.lon = lo; } } else { o.lat = null; o.lon = null; }
      var dup = db.hospitals.filter(function (h) { return !h.archived && normAddr(h.name) === normAddr(o.name) && normAddr(h.district) === normAddr(o.district) && (!existing || h.id !== existing.id); })[0];
      if (dup && !f.name) f.name = "A hospital with this name already exists in this district (" + dup.id + ").";
      if (Object.keys(f).length) throw vErr(f);
      return o;
    }
    api.addHospital = function (actor, d) {
      need(actor, "hospital.manage");
      return transact(function (db) { var o = validateHosp(db, d || {}, null), h = Object.assign({ id: nextId(db, "HSP", 4), archived: false, source: str(d.source) === "registry" ? "registry" : "manual" }, o); db.hospitals.push(h); audit(db, actor, "hospital.add", "hospital", h.id, { name: h.name }); return clone(h); });
    };
    api.updateHospital = function (actor, id, d) {
      need(actor, "hospital.manage");
      return transact(function (db) { var h = must(db, "hospitals", id, "Hospital"); var o = validateHosp(db, Object.assign({}, h, d || {}), h); Object.assign(h, o); audit(db, actor, "hospital.edit", "hospital", h.id, {}); return clone(h); });
    };
    api.importHospitals = function (actor, list) {
      need(actor, "hospital.manage");
      return transact(function (db) {
        var added = 0, skipped = 0;
        (list || []).forEach(function (x) {
          try {
            var o = validateHosp(db, { name: x.name, address: x.address || x.district, district: x.district, state: x.state, phone: normPhone(x.phone) ? x.phone : "", lat: x.lat, lon: x.lon, regRef: x.regRef, services: x.services, edStatus: "UNKNOWN" }, null);
            db.hospitals.push(Object.assign({ id: nextId(db, "HSP", 4), archived: false, source: "registry" }, o)); added++;
          } catch (e) { skipped++; }
        });
        audit(db, actor, "hospital.import", "hospital", "-", { added: added, skipped: skipped });
        return { added: added, skipped: skipped };
      });
    };
    api.archiveHospital = function (actor, id) {
      need(actor, "hospital.manage");
      return transact(function (db) {
        var h = must(db, "hospitals", id, "Hospital");
        if (db.requests.some(function (r) { return r.destHospitalId === h.id && !inList(r.status, TERMINAL_REQ); })) throw rule("Patients are on the way to this hospital. Change their destination first.");
        h.archived = true; audit(db, actor, "hospital.archive", "hospital", h.id, {}); return clone(h);
      });
    };
    api.listHospitals = function (actor, f) {
      need(actor, "hospital.view"); f = f || {}; var db = read(), q = str(f.q).toLowerCase();
      return db.hospitals.filter(function (h) { return (f.includeArchived || !h.archived) && (!f.district || normAddr(h.district) === normAddr(f.district)) && (!q || (h.id + " " + h.name + " " + h.address + " " + h.district).toLowerCase().indexOf(q) >= 0); }).map(function (h) {
        var v = clone(h); v.incoming = db.requests.filter(function (r) { return r.destHospitalId === h.id && inList(r.status, ACTIVE_REQ); }).length; return v;
      });
    };
    api.incomingTransfers = function (actor) {
      need(actor, "hospital.confirm"); var db = read();
      return db.requests.filter(function (r) { return r.destHospitalId && (actor.role !== "hospital" || r.destHospitalId === actor.hospitalId) && (inList(r.status, ACTIVE_REQ) || (r.status === "COMPLETED" && now() - r.times.completedAt < 86400000)); }).map(function (r) { return viewRequest(db, actor, r); });
    };
    api.hospitalName = function (id) { var h = find(read().hospitals, id); return h ? h.name : ""; };
    api.lookup = function (coll, id) { var x = find(read()[coll] || [], id); return x ? clone(x) : null; };

    /* ---------------- metrics & reports ---------------- */
    function avg(a) { return a.length ? a.reduce(function (s, x) { return s + x; }, 0) / a.length : null; }
    function inRange(t, f) { return (!f.from || t >= Date.parse(f.from + "T00:00:00")) && (!f.to || t <= Date.parse(f.to + "T23:59:59.999")); }
    api.metrics = function (actor, f) {
      if (!can(actor, "reports.view") && !can(actor, "fleet.view")) throw deny();
      f = f || {}; var db = read(), amb = db.ambulances.filter(function (a) { return !a.archived; });
      var reqs = db.requests.filter(function (r) { return inRange(r.createdAt, f); });
      var resp = reqs.filter(function (r) { return r.times.firstAtSceneAt; }).map(function (r) { return (r.times.firstAtSceneAt - r.createdAt) / 60000; });
      var cnt = function (st) { return amb.filter(function (a) { return inList(a.status, st); }).length; };
      return {
        totalAmbulances: amb.length, available: cnt(["AVAILABLE"]), onDuty: amb.filter(function (a) { return !inList(a.status, ["MAINTENANCE", "OUT_OF_SERVICE"]); }).length,
        onCall: cnt(AMB_ON_CALL), maintenance: cnt(["MAINTENANCE"]), outOfService: cnt(["OUT_OF_SERVICE"]), returning: cnt(["RETURNING"]),
        totalRequests: reqs.length, pending: reqs.filter(function (r) { return r.status === "PENDING"; }).length,
        active: reqs.filter(function (r) { return inList(r.status, ACTIVE_REQ); }).length,
        completed: reqs.filter(function (r) { return r.status === "COMPLETED"; }).length, cancelled: reqs.filter(function (r) { return r.status === "CANCELLED"; }).length,
        avgResponseMin: resp.length ? Math.round(avg(resp) * 10) / 10 : null, responseSamples: resp.length,
        critical: reqs.filter(function (r) { return r.priority === "CRITICAL" && !inList(r.status, TERMINAL_REQ); }).length,
        needsReassignment: reqs.filter(function (r) { return r.needsReassignment && !inList(r.status, TERMINAL_REQ) && !(r.dispatchId && find(db.dispatches, r.dispatchId).status === "ACTIVE"); }).length
      };
    };
    function bucketKey(t, unit) {
      var d = new Date(t); d.setHours(0, 0, 0, 0);
      if (unit === "week") { var wd = (d.getDay() + 6) % 7; d.setDate(d.getDate() - wd); }
      if (unit === "month") return d.getFullYear() + "-" + pad(d.getMonth() + 1, 2);
      return ymd(d.getTime());
    }
    function series(reqs, unit, n) {
      var out = [], d = new Date(now()); d.setHours(0, 0, 0, 0);
      if (unit === "week") d.setDate(d.getDate() - (d.getDay() + 6) % 7);
      if (unit === "month") d.setDate(1);
      for (var i = n - 1; i >= 0; i--) {
        var x = new Date(d.getTime());
        if (unit === "day") x.setDate(x.getDate() - i); else if (unit === "week") x.setDate(x.getDate() - 7 * i); else x.setMonth(x.getMonth() - i);
        out.push({ key: bucketKey(x.getTime(), unit), total: 0, completed: 0, cancelled: 0 });
      }
      var idx = {}; out.forEach(function (b, i) { idx[b.key] = i; });
      reqs.forEach(function (r) { var k = bucketKey(r.createdAt, unit); if (idx[k] != null) { var b = out[idx[k]]; b.total++; if (r.status === "COMPLETED") b.completed++; if (r.status === "CANCELLED") b.cancelled++; } });
      return out;
    }
    api.reports = function (actor, f) {
      need(actor, "reports.view"); f = f || {}; var db = read(), t = now();
      var reqs = db.requests.filter(function (r) { return inRange(r.createdAt, f); });
      var periodMin = Math.max(1, ((f.to ? Date.parse(f.to + "T23:59:59.999") : t) - (f.from ? Date.parse(f.from + "T00:00:00") : (reqs.length ? Math.min.apply(null, reqs.map(function (r) { return r.createdAt; })) : t - 86400000))) / 60000);
      var dist = {}; reqs.forEach(function (r) { var k = r.pickup.district || "—"; var x = dist[k] || (dist[k] = { district: k, total: 0, completed: 0, cancelled: 0, resp: [] }); x.total++; if (r.status === "COMPLETED") x.completed++; if (r.status === "CANCELLED") x.cancelled++; if (r.times.firstAtSceneAt) x.resp.push((r.times.firstAtSceneAt - r.createdAt) / 60000); });
      var cat = CATEGORIES.map(function (c) { return { key: c[0], label: c[1], total: reqs.filter(function (r) { return r.category === c[0]; }).length }; });
      var pri = PRIORITIES.map(function (p) { return { key: p[0], label: p[1], total: reqs.filter(function (r) { return r.priority === p[0]; }).length }; });
      var reqIds = {}; reqs.forEach(function (r) { reqIds[r.id] = 1; });
      var util = db.ambulances.filter(function (a) { return !a.archived || f.includeArchived; }).map(function (a) {
        var ds = db.dispatches.filter(function (d) { return d.ambulanceId === a.id && reqIds[d.requestId]; });
        var busy = ds.reduce(function (s, d) { return s + Math.max(0, ((d.endedAt || (d.status === "ACTIVE" ? t : d.times.dispatchedAt)) - d.times.dispatchedAt) / 60000); }, 0);
        return { id: a.id, regNo: a.regNo, type: a.type, status: a.status, trips: ds.length, completed: ds.filter(function (d) { return d.status === "COMPLETED"; }).length, busyMin: Math.round(busy), utilisationPct: Math.round(busy / periodMin * 1000) / 10 };
      });
      var dispatched = reqs.filter(function (r) { return r.times.firstDispatchedAt; });
      var m = function (a, b) { var v = reqs.filter(function (r) { return r.times[a] && r.times[b]; }).map(function (r) { return (r.times[b] - r.times[a]) / 60000; }); return v.length ? Math.round(avg(v) * 10) / 10 : null; };
      return {
        definitions: {
          responseTime: "Call-to-scene: time from request registration (createdAt) to the first arrival at the pickup location (firstAtSceneAt).",
          dispatchDelay: "Registration (createdAt) to first dispatch (firstDispatchedAt).",
          sceneToHospital: "Patient pickup (pickupAt) to hospital arrival (hospitalAt).",
          completionRate: "Completed requests ÷ requests that were dispatched at least once.",
          utilisation: "Minutes an ambulance spent on dispatches (dispatch to completion/cancellation) ÷ minutes in the reporting period."
        },
        daily: series(reqs, "day", 14), weekly: series(reqs, "week", 8), monthly: series(reqs, "month", 12),
        district: Object.keys(dist).sort().map(function (k) { var x = dist[k]; return { district: k, total: x.total, completed: x.completed, cancelled: x.cancelled, avgResponseMin: x.resp.length ? Math.round(avg(x.resp) * 10) / 10 : null }; }),
        category: cat, priority: pri, utilisation: util,
        avgResponseMin: m("createdAt", "firstAtSceneAt"), avgDispatchDelayMin: m("createdAt", "firstDispatchedAt"), avgSceneToHospitalMin: m("pickupAt", "hospitalAt"),
        completionRatePct: dispatched.length ? Math.round(dispatched.filter(function (r) { return r.status === "COMPLETED"; }).length / dispatched.length * 1000) / 10 : null,
        dispatchedCount: dispatched.length,
        cancelled: reqs.filter(function (r) { return r.status === "CANCELLED"; }).map(function (r) { return { id: r.id, at: r.times.cancelledAt, reason: r.cancel ? r.cancel.reason : "", district: r.pickup.district, category: labelOf(CATEGORIES, r.category) }; }),
        maintenance: db.maintenance.map(clone).reverse(),
        expiring: db.ambulances.filter(function (a) { return !a.archived; }).reduce(function (out, a) { ["nextServiceDue", "insuranceValidUntil", "fitnessValidUntil", "registrationValidUntil"].forEach(function (k) { var n = daysUntil(a[k], t); if (n != null && n <= 30) out.push({ id: a.id, regNo: a.regNo, item: k, date: a[k], days: n }); }); return out; }, []),
        staff: db.staff.filter(function (s) { return !s.archived; }).map(function (s) { var ds = db.dispatches.filter(function (d) { return (d.driverId === s.id || d.emtId === s.id) && reqIds[d.requestId]; }); var last = ds.length ? Math.max.apply(null, ds.map(function (d) { return d.times.dispatchedAt; })) : null; return { id: s.id, name: s.name, kind: s.kind, duty: s.duty, trips: ds.length, completed: ds.filter(function (d) { return d.status === "COMPLETED"; }).length, lastTrip: last, docValidUntil: s.kind === "DRIVER" ? s.licenceExpiry : s.certValidUntil, docExpired: s.kind === "DRIVER" ? dateExpired(s.licenceExpiry, t) : dateExpired(s.certValidUntil, t) }; })
      };
    };
    api.history = function (actor, f) {
      var list = api.listRequests(actor, Object.assign({}, f, { sort: "recent" })), db = read();
      return list.map(function (r) {
        var d = r.dispatch || (r.dispatchIds && r.dispatchIds.length ? clone(find(db.dispatches, r.dispatchIds[r.dispatchIds.length - 1])) : null);
        return { id: r.id, patient: r.patientName || "(unknown)", category: labelOf(CATEGORIES, r.category), priority: labelOf(PRIORITIES, r.priority), pickup: [r.pickup.address, r.pickup.city, r.pickup.district].filter(Boolean).join(", "), district: r.pickup.district, ambulance: d ? d.regNo : "", driver: d ? d.driverName : "", emt: d ? d.emtName : "", requestAt: r.createdAt, dispatchAt: r.times.firstDispatchedAt || null, pickupAt: r.times.pickupAt || null, hospitalAt: r.times.hospitalAt || null, completedAt: r.times.completedAt || null, status: REQ_STATUS[r.status], statusKey: r.status, reassignments: Math.max(0, (r.dispatchIds || []).length - 1) };
      });
    };
    api.auditLog = function (actor, f) {
      need(actor, "audit.view"); f = f || {}; var db = read(), q = str(f.q).toLowerCase();
      return db.audit.filter(function (x) { return !q || (x.action + " " + x.entityId + " " + x.by).toLowerCase().indexOf(q) >= 0; }).slice().reverse().map(clone);
    };
    api.exportAll = function (actor) { need(actor, "data.admin"); return JSON.stringify(read(), null, 1); };
    api.resetAll = function (actor, confirmText) {
      need(actor, "data.admin");
      if (confirmText !== "RESET") throw vErr({ confirm: "Type RESET to confirm." });
      return transact(function (db) { var keep = db.audit.slice(-1000); var e = emptyDb(); Object.keys(e).forEach(function (k) { db[k] = e[k]; }); db.audit = keep; audit(db, actor, "data.reset", "module", "-", {}); return true; });
    };
    api.loadTrainingData = function (actor, hospitals) {
      need(actor, "data.admin");
      var t = now(), y = function (n) { return ymd(t + n * 86400000); };
      var drivers = [["Ramesh Kale", "MH1220150012345"], ["Sunil Gaikwad", "MH1420160023456"], ["Prakash More", "MH4220170034567"], ["Anwar Shaikh", "MH1220180045678"], ["Vijay Jadhav", "MH1220190056789"], ["Kiran Bhosale", "MH1420200067890"]];
      var emts = [["Neha Patil", "B.Sc Nursing + EMT-Basic"], ["Sachin Pawar", "Diploma Emergency Medical Technology"], ["Asha Shinde", "GNM + Advanced Cardiac Life Support"], ["Rahul Deshmukh", "EMT-Basic"], ["Pooja Kulkarni", "B.Sc Nursing + EMT-Advanced"], ["Mahesh Sawant", "EMT-Basic"]];
      var ids = { d: [], e: [] }, a = { role: "superadmin", name: actor.name || "Super Administrator" };
      drivers.forEach(function (x, i) { ids.d.push(api.addStaff(a, { kind: "DRIVER", name: x[0], phone: "90000000" + pad(i + 11, 2), licenceNo: x[1], licenceExpiry: y(400 + i * 30), duty: i < 5 ? "ON_DUTY" : "OFF_DUTY", training: true }).id); });
      emts.forEach(function (x, i) { ids.e.push(api.addStaff(a, { kind: "EMT", name: x[0], phone: "90000001" + pad(i + 11, 2), qualification: x[1], certValidUntil: y(300 + i * 20), duty: i < 5 ? "ON_DUTY" : "OFF_DUTY", training: true }).id); });
      var bases = [["Sub-District Hospital, Baramati", 18.1518, 74.5777], ["PHC Supe", 18.2333, 74.3667], ["Rural Hospital, Indapur", 18.1167, 75.0333], ["Sub-District Hospital, Daund", 18.4667, 74.5833], ["PHC Jejuri", 18.2758, 74.1606], ["Aundh District Hospital, Pune", 18.5590, 73.8074]];
      var types = ["Advanced Life Support (ALS)", "Basic Life Support (BLS)", "Basic Life Support (BLS)", "Advanced Life Support (ALS)", "Basic Life Support (BLS)", "Patient Transport Vehicle"];
      bases.forEach(function (b, i) {
        var amb = api.addAmbulance(a, { regNo: "MH 12 TR " + pad(1081 + i, 4), type: types[i], model: i % 2 ? "Force Traveller" : "Tata Winger", category: "Van", base: b[0], district: "Pune", state: "Maharashtra", lastService: y(-40 - i * 7), nextServiceDue: y(i === 2 ? 12 : 80 + i), insuranceValidUntil: y(200 + i * 10), fitnessValidUntil: y(250), registrationValidUntil: y(1500), homeDriverId: ids.d[i], homeEmtId: ids.e[i], equipment: { oxygen: true, stretcher: true, firstAid: true, defib: types[i].indexOf("ALS") >= 0, monitor: types[i].indexOf("ALS") >= 0, ventilator: i === 0, suction: true, spineBoard: true }, training: true });
        api.updateLocation(a, amb.id, { lat: b[1], lon: b[2], source: "SIMULATED" });
      });
      if (hospitals && hospitals.length) api.importHospitals(a, hospitals);
      transact(function (db) { audit(db, actor, "data.training", "module", "-", { ambulances: bases.length, staff: drivers.length + emts.length }); });
      return true;
    };

    /* expose internals for tests */
    api._read = read; api._transact = transact; api._adapter = adapter;
    return api;
  }

  /* ------------------------------------------------------------------ */
  /* CSV & formatting helpers                                            */
  /* ------------------------------------------------------------------ */
  function csvCell(v) {
    var s = v == null ? "" : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // formula-injection guard
    if (/[",\n\r]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
    return s;
  }
  function toCSV(rows, cols) {
    return [cols.map(function (c) { return csvCell(c[1]); }).join(",")].concat(rows.map(function (r) { return cols.map(function (c) { return csvCell(typeof c[0] === "function" ? c[0](r) : r[c[0]]); }).join(","); })).join("\r\n");
  }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"'`]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;", "`": "&#96;" }[c]; }); }

  return {
    VERSION: VERSION, CATEGORIES: CATEGORIES, PRIORITIES: PRIORITIES, SOURCES: SOURCES, REQ_STATUS: REQ_STATUS, ACTIVE_REQ: ACTIVE_REQ, TERMINAL_REQ: TERMINAL_REQ,
    AMB_STATUS: AMB_STATUS, AMB_ON_CALL: AMB_ON_CALL, AMB_TYPES: AMB_TYPES, VEHICLE_CATEGORIES: VEHICLE_CATEGORIES, EQUIPMENT: EQUIPMENT, DUTY: DUTY, LOC_SOURCES: LOC_SOURCES,
    STATES: STATES, STAGES: STAGES, STAGE_ORDER: STAGE_ORDER, SCENE_OUTCOMES: SCENE_OUTCOMES, ROLES: ROLES, PERMS: PERMS,
    can: can, roleLabel: roleLabel, labelOf: labelOf, prioRank: prioRank,
    normPhone: normPhone, normReg: normReg, normDL: normDL, normPin: normPin, parseDate: parseDate, maskPhone: maskPhone, maskName: maskName,
    memoryAdapter: memoryAdapter, localStorageAdapter: localStorageAdapter, createEngine: createEngine, toCSV: toCSV, csvCell: csvCell, esc: esc, ymd: ymd
  };
});


/* ---- src/providers/amb108-providers.js ---- */
/* ============================================================================
   Ambulance (108) Module — LOCATION & ROUTING PROVIDERS   namespace: AMB108Providers

   No real GPS, vehicle-tracking, map or routing service exists in the Bharat
   HIE Portal. So:
   - SimulatedProvider (default) moves ambulances along straight lines for
     training. Every position it writes is stored with source "SIMULATED" and
     the UI labels it "SIMULATED POSITION – not real GPS".
   - HttpTrackingProvider is the integration point for a real AVL / GPS
     backend. It validates every response and fails safely (no crash, no
     fabricated positions) on timeouts, HTTP errors, bad JSON or bad values.
   - Routing / ETA: none connected. eta() returns null with a reason, so the UI
     shows "ETA not available — no routing service connected".
   ========================================================================== */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.AMB108Providers = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  function validLatLon(lat, lon) {
    return typeof lat === "number" && typeof lon === "number" && isFinite(lat) && isFinite(lon) && lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180;
  }
  function kmBetween(a, b) {
    var R = 6371, x = (b.lat - a.lat) * Math.PI / 180, y = (b.lon - a.lon) * Math.PI / 180;
    var h = Math.sin(x / 2) * Math.sin(x / 2) + Math.cos(a.lat * Math.PI / 180) * Math.cos(b.lat * Math.PI / 180) * Math.sin(y / 2) * Math.sin(y / 2);
    return 2 * R * Math.asin(Math.sqrt(h));
  }

  /* Simulated provider: moves each on-call ambulance a step toward its target. */
  function SimulatedProvider() {
    return {
      kind: "SIMULATED",
      label: "Simulation mode — positions are generated for training and are NOT real GPS",
      isReal: false,
      /* targets: [{ambulanceId, from:{lat,lon}, to:{lat,lon}}] → [{ambulanceId, lat, lon, source}] */
      step: function (targets, fraction) {
        fraction = fraction == null ? 0.25 : fraction;
        return (targets || []).filter(function (t) { return t && t.from && t.to && validLatLon(t.from.lat, t.from.lon) && validLatLon(t.to.lat, t.to.lon); }).map(function (t) {
          var d = kmBetween(t.from, t.to), f = d < 0.2 ? 1 : fraction;
          return { ambulanceId: t.ambulanceId, lat: t.from.lat + (t.to.lat - t.from.lat) * f, lon: t.from.lon + (t.to.lon - t.from.lon) * f, source: "SIMULATED" };
        });
      },
      eta: function () { return { minutes: null, reason: "ETA not available — no routing service is connected (straight line shown is not a road route)." }; }
    };
  }

  /* HTTP provider for a real tracking backend.
     Expected response: {"positions":[{"ambulanceId":"AMB-0001","lat":18.5,"lon":73.8,"at":1734760000000}]} */
  function HttpTrackingProvider(cfg) {
    cfg = cfg || {};
    var fetchFn = cfg.fetch || (typeof fetch !== "undefined" ? fetch.bind(typeof window !== "undefined" ? window : undefined) : null);
    return {
      kind: "API", isReal: true, label: "Live tracking API: " + (cfg.url || "(not configured)"),
      refresh: function (now) {
        now = now || Date.now();
        if (!cfg.url) return Promise.resolve({ ok: false, error: "No tracking API URL configured.", positions: [] });
        if (!/^https:\/\//i.test(cfg.url)) return Promise.resolve({ ok: false, error: "Tracking API must use HTTPS.", positions: [] });
        if (!fetchFn) return Promise.resolve({ ok: false, error: "Network requests are not available.", positions: [] });
        var timeout = cfg.timeoutMs || 8000, timer;
        var to = new Promise(function (res) { timer = setTimeout(function () { res({ __timeout: true }); }, timeout); });
        var req = Promise.resolve().then(function () { return fetchFn(cfg.url, { headers: cfg.headers || {}, credentials: "omit" }); });
        return Promise.race([req, to]).then(function (res) {
          clearTimeout(timer);
          if (res && res.__timeout) return { ok: false, error: "Tracking API timed out after " + timeout / 1000 + " s.", positions: [] };
          if (!res || !res.ok) return { ok: false, error: "Tracking API error (HTTP " + (res && res.status) + ").", positions: [] };
          return res.text().then(function (txt) {
            var j; try { j = JSON.parse(txt); } catch (e) { return { ok: false, error: "Tracking API returned invalid JSON.", positions: [] }; }
            if (!j || !Array.isArray(j.positions)) return { ok: false, error: "Tracking API response has no 'positions' list.", positions: [] };
            var good = [], bad = 0;
            j.positions.forEach(function (p) {
              var at = Number(p && p.at);
              if (p && typeof p.ambulanceId === "string" && validLatLon(p.lat, p.lon) && isFinite(at) && at <= now + 60000 && at > now - 86400000) good.push({ ambulanceId: p.ambulanceId.slice(0, 40), lat: p.lat, lon: p.lon, at: at, source: "API" });
              else bad++;
            });
            return { ok: true, positions: good, rejected: bad };
          });
        }).catch(function (e) { clearTimeout(timer); return { ok: false, error: "Tracking API unreachable (" + (e && e.message ? e.message : "network error") + ").", positions: [] }; });
      },
      eta: function () { return { minutes: null, reason: "ETA requires a routing service; none is configured." }; }
    };
  }

  /* Device GPS (browser geolocation) — for a driver's phone; consent prompt is the browser's. */
  function deviceLocation(geo, timeoutMs) {
    geo = geo || (typeof navigator !== "undefined" ? navigator.geolocation : null);
    return new Promise(function (res) {
      if (!geo) return res({ ok: false, error: "Location services are not available on this device." });
      try {
        geo.getCurrentPosition(function (p) {
          var la = p && p.coords && p.coords.latitude, lo = p && p.coords && p.coords.longitude;
          if (!validLatLon(la, lo)) return res({ ok: false, error: "The device returned an invalid location." });
          res({ ok: true, lat: la, lon: lo, accuracy: p.coords.accuracy, source: "DEVICE" });
        }, function (e) { res({ ok: false, error: (e && e.code === 1) ? "Location permission was denied." : "Could not get the device location." }); }, { timeout: timeoutMs || 8000, maximumAge: 30000 });
      } catch (e) { res({ ok: false, error: "Could not get the device location." }); }
    });
  }

  return { SimulatedProvider: SimulatedProvider, HttpTrackingProvider: HttpTrackingProvider, deviceLocation: deviceLocation, validLatLon: validLatLon, kmBetween: kmBetween };
});


/* ---- src/integration/amb108-portal-adapter.js ---- */
/* ============================================================================
   Ambulance (108) Module — BHARAT HIE PORTAL ADAPTER
   Load BEFORE amb108-ui.js. The only file that knows about the portal.

   Integration points (all read-only towards the portal, except one click hook):
   1. Service tile hook: the portal's "Ambulance (108)" service opens its module
      through a hidden launch button (.hs-launch[data-mod="amb"], created by the
      existing Hospital-loop script). A capture-phase listener redirects that one
      click to this module. Nothing in the portal is edited. Set
      AMB108_CONFIG.takeOverServiceTile = false to keep the old screen instead.
   2. Initial role: portal "Admin" → Super Administrator; anyone else starts as
      Public (call-108 screen) and can pick a staff role (simulated sign-in).
   3. Hospital registry: government hospitals / medical colleges / CHCs from the
      portal's embedded facility registry (window.MH_DIR), offered for import.
   4. Citizen SOS requests saved by the portal's existing Ambulance SOS page
      (localStorage "bh-hosp-v1") are imported read-only into the dispatch queue
      (idempotent; the portal store is never written).
   5. window.openAmbulance108(tab) for any other entry point.
   ========================================================================== */
(function () {
  "use strict";
  if (window.__amb108Adapter) return; window.__amb108Adapter = 1;
  var cfg = window.AMB108_CONFIG = window.AMB108_CONFIG || {};

  function portalUser() { try { /* global lexical `S` of the portal's main script */ return (typeof S !== "undefined" && S && S.user) ? S.user : null; } catch (e) { return null; } }

  if (!cfg.initialActor) cfg.initialActor = function () {
    var u = portalUser();
    if (u && u.role === "admin") return { role: "superadmin", name: (u.name || "Admin") + " (portal Admin)" };
    return { role: "public", name: "Public" };
  };

  if (!cfg.hospitalRegistry) cfg.hospitalRegistry = function () {
    var j = window.MH_DIR; if (!j || !j.fac || !j.tkeys) return [];
    var keep = { hosp: 1, mc: 1, chc: 1 }, out = [];
    j.fac.forEach(function (f) {
      var t = j.tkeys[f[1]];
      if (!keep[t] || f[8] !== 0) return; // government facilities only
      out.push({ name: String(f[0]).slice(0, 150), address: [f[4], f[3], f[5]].filter(Boolean).join(", ").slice(0, 300) || "Address not in registry", district: j.districts[f[2]] || "", state: "Maharashtra", lat: typeof f[6] === "number" ? f[6] : "", lon: typeof f[7] === "number" ? f[7] : "", phone: f[11] || "", regRef: "Portal facility registry (" + (t === "mc" ? "medical college" : t === "chc" ? "CHC / rural hospital" : "government hospital") + ")" });
    });
    return out;
  };

  if (!cfg.citizenHelp && typeof window.openAmbulance === "function") cfg.citizenHelp = function () {
    if (window.AMB108) window.AMB108.close();
    window.openAmbulance("sos"); // the portal's existing citizen SOS page, unchanged
  };

  if (!cfg.externalRequests) cfg.externalRequests = function () {
    var db; try { db = JSON.parse(localStorage.getItem("bh-hosp-v1") || "{}"); } catch (e) { return []; }
    var CAT = { labour: "PREGNANCY", accident: "ROAD_ACCIDENT", heart: "CARDIAC", breath: "BREATHING", uncon: "UNCONSCIOUS", stroke: "STROKE", burn: "BURNS" };
    var day = Date.now() - 86400000;
    return (db.reqs || []).filter(function (r) { return r && r.id && r.status === "Waiting for ambulance" && r.t0 > day; }).map(function (r) {
      var crit = r.notBreathing || r.conscious === false || r.bleeding || ["heart", "stroke", "uncon", "labour"].indexOf(r.type) >= 0;
      var hasGps = typeof r.lat === "number" && typeof r.lon === "number";
      return {
        externalRef: "bh-hosp-v1:" + r.id, source: "Citizen portal (SOS page)",
        category: CAT[r.type] || "OTHER", priority: crit ? "CRITICAL" : "HIGH",
        patientName: r.name || "", patientAge: /^\d{1,3}$/.test(String(r.age || "")) ? r.age : "", contact: r.mobile || "",
        pickup: { address: (r.place && String(r.place).length >= 5) ? r.place : (r.place ? r.place + " (citizen)" : "Location shared by GPS from citizen SOS"), district: r.district || "Not stated (citizen SOS)", state: "Maharashtra", lat: hasGps ? r.lat : "", lon: hasGps ? r.lon : "", gpsConsent: hasGps },
        info: "Citizen SOS page: " + (r.conscious === false ? "NOT awake" : "awake") + (r.notBreathing ? "; NOT breathing normally" : "") + (r.bleeding ? "; heavy bleeding" : "") + ". Requested " + new Date(r.t0).toLocaleString("en-IN") + "."
      };
    });
  };

  /* 1. service-tile hook (capture phase runs before the old button's own listener) */
  if (cfg.takeOverServiceTile !== false) {
    document.addEventListener("click", function (e) {
      var b = e.target && e.target.closest && e.target.closest('.hs-launch[data-mod="amb"]');
      if (!b || !window.AMB108) return;
      e.preventDefault(); e.stopImmediatePropagation();
      window.AMB108.open();
    }, true);
  }
  window.openAmbulance108 = function (tab) { if (window.AMB108) window.AMB108.open(tab); };
})();


/* ---- src/ui/amb108-ui.js ---- */
/* ============================================================================
   Ambulance (108) Module — USER INTERFACE        window.AMB108.open(tab)

   Full-screen overlay (#amb108-root), same pattern as the portal's other
   modules (#hs-root, #cn-root …). All CSS classes are prefixed "a108-".
   Every action goes through AMB108Core, which enforces permissions; the UI
   hiding a button is only a convenience.

   Config (optional, set before this file loads):  window.AMB108_CONFIG = {
     storageKey: "bh-amb108-v1",
     initialActor: function(){ return {role:"dispatcher", name:"…"} },
     hospitalRegistry: function(){ return [ {name,address,district,state,lat,lon,phone,regRef} ] },
     citizenHelp: function(){ … open the portal's citizen SOS page … },
     externalRequests: function(){ return [ {externalRef, …request fields} ] }
   }
   ========================================================================== */
(function () {
  "use strict";
  if (window.AMB108) return;
  const C = window.AMB108Core, PV = window.AMB108Providers;
  if (!C || !PV) { console.error("[AMB108] core/providers not loaded"); return; }
  const CFG = window.AMB108_CONFIG || {};
  const KEY = CFG.storageKey || "bh-amb108-v1";
  const CFG_KEY = KEY + ":cfg";
  const esc = C.esc;

  /* ---------------------------- engine ---------------------------- */
  let storageOk = true, E;
  try { localStorage.setItem(KEY + ":probe", "1"); localStorage.removeItem(KEY + ":probe"); E = C.createEngine({ adapter: C.localStorageAdapter(KEY) }); }
  catch (e) { storageOk = false; E = C.createEngine({ adapter: C.memoryAdapter() }); }

  function loadCfg() { try { return JSON.parse(localStorage.getItem(CFG_KEY) || "{}") || {}; } catch (e) { return {}; } }
  function saveCfg(c) { try { localStorage.setItem(CFG_KEY, JSON.stringify(c)); } catch (e) {} }

  /* ---------------------------- state ----------------------------- */
  const PAGE = 25;
  const U = {
    tab: "", actor: null, f: {}, pg: {}, modal: null, busy: false, toastT: null, opener: null,
    sim: { on: false, timer: null }, trackSel: "", trackMsg: "", repPeriod: "daily", subStaff: "DRIVER"
  };
  function actor() {
    if (!U.actor) { let a = null; try { a = CFG.initialActor && CFG.initialActor(); } catch (e) {} U.actor = a && a.role ? a : { role: "public", name: "Public" }; }
    return U.actor;
  }
  const can = p => C.can(actor(), p);

  /* ---------------------------- helpers --------------------------- */
  const pad = n => (n < 10 ? "0" : "") + n;
  function dt(t) { if (!t) return "—"; const d = new Date(t); return pad(d.getDate()) + "-" + ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getMonth()] + " " + pad(d.getHours()) + ":" + pad(d.getMinutes()); }
  function dts(t) { if (!t) return ""; const d = new Date(t); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + " " + pad(d.getHours()) + ":" + pad(d.getMinutes()); }
  const hmAgo = t => { if (!t) return "never"; const m = Math.round((Date.now() - t) / 60000); return m < 1 ? "just now" : m < 60 ? m + " min ago" : Math.round(m / 60) + " h ago"; };
  const mins = (a, b) => (a && b ? Math.round((b - a) / 60000) + " min" : "—");
  const catL = k => C.labelOf(C.CATEGORIES, k), priL = k => C.labelOf(C.PRIORITIES, k);
  const hospName = id => (id ? E.hospitalName(id) || id : "");
  function pill(text, tone) { return `<span class="a108-pill ${tone || ""}">${esc(text)}</span>`; }
  function prioPill(p) { return pill(priL(p), { CRITICAL: "crit", HIGH: "warn", MEDIUM: "info", ROUTINE: "mute" }[p]); }
  function reqPill(s) { return pill(C.REQ_STATUS[s] || s, s === "PENDING" ? "warn" : s === "COMPLETED" ? "ok" : s === "CANCELLED" ? "mute" : "info"); }
  function ambPill(s) { return pill(C.AMB_STATUS[s] || s, s === "AVAILABLE" ? "ok" : s === "MAINTENANCE" ? "warn" : s === "OUT_OF_SERVICE" ? "crit-soft" : s === "RETURNING" ? "mute" : "info"); }
  function opts(list, sel, blank) { return (blank != null ? `<option value="">${esc(blank)}</option>` : "") + list.map(o => { const v = Array.isArray(o) ? o[0] : o, l = Array.isArray(o) ? o[1] : o; return `<option value="${esc(v)}"${String(sel) === String(v) ? " selected" : ""}>${esc(l)}</option>`; }).join(""); }
  function btn(label, act, attrs, cls) { return `<button type="button" class="a108-btn ${cls || ""}" data-act="${act}" ${attrs || ""}>${label}</button>`; }
  function empty(t, sub) { return `<div class="a108-empty"><b>${esc(t)}</b>${sub ? `<span>${sub}</span>` : ""}</div>`; }
  function kpi(v, label, tone, hint) { return `<div class="a108-kpi ${tone || ""}" ${hint ? `title="${esc(hint)}"` : ""}><b>${esc(v)}</b><span>${esc(label)}</span></div>`; }
  function table(head, rows, cls) { return `<div class="a108-tw"><table class="a108-t ${cls || ""}"><thead><tr>${head.map(h => `<th scope="col">${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table></div>`; }
  function pager(key, total) {
    const p = U.pg[key] || 0, n = Math.ceil(total / PAGE); if (n <= 1) return total ? `<div class="a108-muted a108-sm">${total} record${total === 1 ? "" : "s"}</div>` : "";
    return `<div class="a108-pager"><span class="a108-muted a108-sm">${p * PAGE + 1}–${Math.min(total, (p + 1) * PAGE)} of ${total}</span>${btn("‹ Prev", "page", `data-k="${key}" data-d="-1" ${p ? "" : "disabled"}`, "sm")}${btn("Next ›", "page", `data-k="${key}" data-d="1" ${p < n - 1 ? "" : "disabled"}`, "sm")}</div>`;
  }
  const slice = (key, list) => { const p = Math.min(U.pg[key] || 0, Math.max(0, Math.ceil(list.length / PAGE) - 1)); U.pg[key] = p; return list.slice(p * PAGE, (p + 1) * PAGE); };
  function token() { return "t" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function download(name, text, type) {
    try { const b = new Blob(["\ufeff" + text], { type: type || "text/csv;charset=utf-8" }), a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); toast("Downloaded " + name); }
    catch (e) { toast("Download is blocked in this browser.", "err"); }
  }
  function printHTML(title, html) {
    let p = document.getElementById("a108-print"); if (!p) { p = document.createElement("div"); p.id = "a108-print"; document.body.appendChild(p); }
    p.innerHTML = `<h1>${esc(title)}</h1><p class="a108-sm">Bharat HIE Portal · Ambulance (108) module · printed ${esc(dts(Date.now()))} by ${esc(C.roleLabel(actor().role))}. Simulation / training system — not connected to the government 108 network.</p>` + html;
    document.documentElement.classList.add("a108-printing");
    setTimeout(() => { try { window.print(); } catch (e) {} document.documentElement.classList.remove("a108-printing"); }, 60);
  }

  /* ---------------------------- charts ---------------------------- */
  function barChart(data, o) {
    o = o || {}; const W = 640, H = o.h || 200, pl = 36, pb = o.rot ? 54 : 26, pt = 14, max = Math.max(1, ...data.map(d => d.value));
    const n = data.length, bw = Math.max(4, Math.min(38, (W - pl - 8) / n - 4)), step = (W - pl - 8) / n;
    const ticks = [0, Math.ceil(max / 2), max].filter((v, i, a) => a.indexOf(v) === i);
    let s = `<svg class="a108-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.label || "Bar chart")}">`;
    ticks.forEach(v => { const y = H - pb - (v / max) * (H - pb - pt); s += `<line x1="${pl}" x2="${W}" y1="${y}" y2="${y}" class="a108-grid"/><text x="${pl - 6}" y="${y + 4}" text-anchor="end" class="a108-ax">${v}</text>`; });
    data.forEach((d, i) => {
      const x = pl + i * step + (step - bw) / 2, h = (d.value / max) * (H - pb - pt), y = H - pb - h;
      s += `<g class="a108-bar"><rect x="${pl + i * step}" y="${pt}" width="${step}" height="${H - pb - pt}" fill="transparent"/><rect x="${x}" y="${y}" width="${bw}" height="${Math.max(0, h)}" rx="${Math.min(4, bw / 2)}" class="a108-barfill"/><title>${esc(d.label)}: ${esc(d.value)}${o.unit ? " " + esc(o.unit) : ""}</title></g>`;
      if (!o.every || i % o.every === 0 || i === n - 1) s += o.rot ? `<text transform="translate(${x + bw / 2},${H - pb + 10}) rotate(-35)" text-anchor="end" class="a108-ax">${esc(d.short || d.label)}</text>` : `<text x="${x + bw / 2}" y="${H - 8}" text-anchor="middle" class="a108-ax">${esc(d.short || d.label)}</text>`;
    });
    return s + `</svg>`;
  }
  function hbars(data) {
    const max = Math.max(1, ...data.map(d => d.value));
    return `<div class="a108-hbars">${data.map(d => `<div class="a108-hb" title="${esc(d.label)}: ${esc(d.value)}"><span class="a108-hb-l">${esc(d.label)}</span><span class="a108-hb-t"><i style="width:${(d.value / max) * 100}%"></i></span><b>${esc(d.value)}</b></div>`).join("")}</div>`;
  }

  /* ---------------------------- shell ----------------------------- */
  const TABS = [
    ["help", "Emergency help", a => a === "public"],
    ["dash", "Dashboard", a => a !== "public" && a !== "hospital" && a !== "driver" && a !== "emt"],
    ["mine", "My trips", a => a === "driver" || a === "emt"],
    ["incoming", "Incoming transfers", a => a === "hospital"],
    ["requests", "Emergency requests", a => ["superadmin", "ambadmin", "dispatcher", "auditor"].includes(a)],
    ["dispatch", "Dispatch board", a => ["superadmin", "ambadmin", "dispatcher"].includes(a)],
    ["track", "Tracking", a => ["superadmin", "ambadmin", "dispatcher", "auditor", "driver", "emt"].includes(a)],
    ["fleet", "Fleet", a => ["superadmin", "ambadmin", "dispatcher", "auditor"].includes(a)],
    ["staff", "Drivers & EMTs", a => ["superadmin", "ambadmin", "dispatcher", "auditor"].includes(a)],
    ["hospitals", "Hospitals", a => a !== "public"],
    ["history", "History", a => a !== "public"],
    ["reports", "Reports", a => C.PERMS["reports.view"].includes(a)],
    ["audit", "Audit log", a => C.PERMS["audit.view"].includes(a)],
    ["system", "System & limits", () => true]
  ];
  const tabsFor = r => TABS.filter(t => t[2](r));
  function root() {
    let r = document.getElementById("amb108-root");
    if (r) return r;
    r = document.createElement("div"); r.id = "amb108-root";
    r.innerHTML = `<div class="a108-shell" role="dialog" aria-modal="true" aria-labelledby="a108-title">
      <header class="a108-top">
        <div class="a108-top-t"><b id="a108-title">Ambulance (108)</b><span>Emergency Response &amp; Ambulance Management</span></div>
        <a class="a108-call" href="tel:108" aria-label="Call 108 ambulance now">📞 Call 108</a>
        <label class="a108-role"><span>Signed in as</span><select data-act="role" aria-label="Role (simulated sign-in)"></select></label>
        <button type="button" class="a108-x" data-act="close" aria-label="Close Ambulance module">✕</button>
      </header>
      <div class="a108-banner" role="note"><b>SIMULATION / TRAINING SYSTEM.</b> Not connected to the government 108 network, any GPS tracker or any hospital system. In a real emergency, <a href="tel:108">call 108</a> first.</div>
      <nav class="a108-tabs" role="tablist" aria-label="Ambulance module sections"></nav>
      <main class="a108-body" id="a108-main" tabindex="-1"></main>
      <div class="a108-live" role="status" aria-live="polite"></div>
    </div>`;
    document.body.appendChild(r);
    r.addEventListener("click", onClick);
    r.addEventListener("change", onChange);
    r.addEventListener("input", onInput);
    r.addEventListener("keydown", onKey);
    r.addEventListener("submit", e => { e.preventDefault(); const b = e.target.querySelector("[data-submit]"); if (b) b.click(); });
    return r;
  }
  function roleOptions() {
    const a = actor(), out = [];
    C.ROLES.forEach(([k, l]) => {
      if (k === "driver" || k === "emt") {
        let staff = []; try { staff = E._read().staff.filter(s => !s.archived && s.kind === (k === "driver" ? "DRIVER" : "EMT")); } catch (e) {}
        if (!staff.length) out.push([k + ":", l + " (add staff first)", true]);
        staff.forEach(s => out.push([k + ":" + s.id, l + " — " + s.name]));
      } else if (k === "hospital") {
        let hs = []; try { hs = E._read().hospitals.filter(h => !h.archived).slice(0, 300); } catch (e) {}
        if (!hs.length) out.push(["hospital:", l + " (add a hospital first)", true]);
        hs.forEach(h => out.push(["hospital:" + h.id, l + " — " + h.name]));
      } else out.push([k, l]);
    });
    const cur = a.role === "driver" || a.role === "emt" ? a.role + ":" + a.staffId : a.role === "hospital" ? "hospital:" + a.hospitalId : a.role;
    return out.map(o => `<option value="${esc(o[0])}"${o[0] === cur ? " selected" : ""}${o[2] ? " disabled" : ""}>${esc(o[1])}</option>`).join("");
  }
  function render() {
    const r = root(), a = actor(), tabs = tabsFor(a.role);
    if (!tabs.some(t => t[0] === U.tab)) U.tab = tabs[0][0];
    r.querySelector("[data-act=role]").innerHTML = roleOptions();
    r.querySelector(".a108-tabs").innerHTML = tabs.map(t => `<button type="button" role="tab" aria-selected="${U.tab === t[0]}" class="${U.tab === t[0] ? "on" : ""}" data-act="tab" data-v="${t[0]}">${esc(t[1])}</button>`).join("");
    const main = r.querySelector(".a108-body"), fe = document.activeElement, fid = fe && fe.id && main.contains(fe) ? fe.id : null, caret = fid && fe.selectionStart;
    let html;
    try { html = health() + (VIEWS[U.tab] || vDash)(); }
    catch (e) { console.error(e); html = `<div class="a108-alert crit" role="alert"><b>This section could not be shown.</b> ${esc(e.message)}</div>`; }
    main.innerHTML = html;
    if (U.modal) renderModal();
    if (fid) { const el = document.getElementById(fid); if (el) { el.focus(); try { if (caret != null) el.setSelectionRange(caret, caret); } catch (x) {} } }
  }
  function health() {
    const h = E.health(); let s = "";
    if (!storageOk) s += `<div class="a108-alert warn" role="alert"><b>Browser storage is blocked.</b> Records are kept in memory only and will be lost when this page closes.</div>`;
    if (h.recovered) s += `<div class="a108-alert warn" role="alert"><b>Stored module data was unreadable</b> and has been set aside as a backup copy in browser storage (key "${esc(KEY)}:corrupt:…"). The module started with empty data. ${btn("Dismiss", "ackRecovered", "", "sm")}</div>`;
    if (h.bytes && h.bytes > 4.2e6) s += `<div class="a108-alert warn"><b>Browser storage is nearly full</b> (${(h.bytes / 1e6).toFixed(1)} MB). Export data from System &amp; limits. A production deployment needs a server database.</div>`;
    return s;
  }
  function toast(msg, kind) {
    const r = root(); let t = r.querySelector(".a108-toast");
    if (!t) { t = document.createElement("div"); t.className = "a108-toast"; t.setAttribute("role", kind === "err" ? "alert" : "status"); r.querySelector(".a108-shell").appendChild(t); }
    t.className = "a108-toast " + (kind || ""); t.textContent = msg; r.querySelector(".a108-live").textContent = msg;
    clearTimeout(U.toastT); U.toastT = setTimeout(() => t && t.remove(), kind === "err" ? 7000 : 3500);
  }

  /* ---------------------------- views ----------------------------- */
  function vPublic() {
    return `<section class="a108-hero"><h2>In an emergency, call 108 first</h2><p>108 is free and works 24×7 from any phone, even without balance. 112 reaches police, fire and ambulance.</p>
      <div class="a108-row"><a class="a108-big" href="tel:108">📞 Call 108 now</a><a class="a108-btn" href="tel:112">🆘 Call 112</a>${CFG.citizenHelp ? btn("🚑 Citizen emergency help page (first aid, request, my request)", "citizenHelp") : ""}</div></section>
      <div class="a108-card"><h3>Operations console for staff</h3><p>This module is the operations console for dispatchers, fleet administrators, crews, hospital coordinators and auditors. Choose your role under <b>Signed in as</b> at the top. Sign-in here is <b>simulated</b>: the portal has no real staff authentication yet.</p></div>`;
  }
  function vDash() {
    const a = actor(), m = E.metrics(a), rp = can("reports.view") ? E.reports(a) : null;
    const recent = can("request.viewAll") ? E.listRequests(a, { sort: "recent" }).slice(0, 8) : [];
    const active = E.listRequests(a, { status: "ACTIVE" });
    const fl = E.listAmbulances(a), byS = {}; fl.forEach(x => byS[x.status] = (byS[x.status] || 0) + 1);
    const noFleet = !m.totalAmbulances;
    return `<div class="a108-h"><h2>Operations dashboard</h2><span class="a108-muted a108-sm">Live from module records · updated ${esc(dt(Date.now()))}</span></div>
      ${noFleet ? `<div class="a108-alert info"><b>No ambulances registered yet.</b> ${can("fleet.manage") ? "Add ambulances under Fleet, or load the clearly labelled training dataset from System &amp; limits." : "Ask an Ambulance Administrator to register the fleet."}</div>` : ""}
      ${m.critical ? `<div class="a108-alert crit" role="alert"><b>${m.critical} open critical request${m.critical > 1 ? "s" : ""}.</b> ${btn("Open dispatch board", "tab", 'data-v="dispatch"', "sm")}</div>` : ""}
      ${m.needsReassignment ? `<div class="a108-alert warn" role="alert"><b>${m.needsReassignment} request${m.needsReassignment > 1 ? "s need" : " needs"} a new ambulance</b> after a breakdown.</div>` : ""}
      <div class="a108-kpis" aria-label="Key figures">
        ${kpi(m.totalAmbulances, "Registered ambulances")}${kpi(m.available, "Available", m.available ? "ok" : (m.totalAmbulances ? "warn" : ""))}
        ${kpi(m.onDuty, "On duty", "", "In service: not under maintenance or out of service")}${kpi(m.onCall, "On emergency calls", "", "Assigned, on the way, at scene, patient onboard or transporting")}
        ${kpi(m.maintenance, "Under maintenance", m.maintenance ? "warn" : "")}${kpi(m.totalRequests, "Total emergency requests")}
        ${kpi(m.pending, "Pending dispatch", m.pending ? "crit" : "")}${kpi(m.completed, "Completed transfers", "ok")}
        ${kpi(m.cancelled, "Cancelled requests")}${kpi(m.avgResponseMin == null ? "—" : m.avgResponseMin + " min", "Average response time", "", "Call-to-scene: registration to first arrival at pickup. " + m.responseSamples + " trip(s) measured.")}
      </div>
      <div class="a108-grid2">
        <div class="a108-card"><h3>Emergency request overview</h3>${hbars([["PENDING"], ["DISPATCHED"], ["EN_ROUTE"], ["AT_SCENE"], ["PATIENT_ONBOARD"], ["TRANSPORTING"], ["AT_HOSPITAL"], ["COMPLETED"], ["CANCELLED"]].map(([s]) => ({ label: C.REQ_STATUS[s], value: E._read().requests.filter(r => r.status === s).length })))}</div>
        <div class="a108-card"><h3>Fleet availability</h3>${noFleet ? empty("No fleet data") : hbars(Object.keys(C.AMB_STATUS).map(s => ({ label: C.AMB_STATUS[s], value: byS[s] || 0 })))}</div>
      </div>
      <div class="a108-card"><h3>Active ambulance dispatches <span class="a108-muted a108-sm">(${active.length})</span></h3>${active.length ? table(["Request", "Priority", "Ambulance", "Crew", "Status", "Since dispatch", "Destination"], active.map(r => `<tr><td>${linkReq(r.id)}</td><td>${prioPill(r.priority)}</td><td>${esc(r.dispatch ? r.dispatch.regNo : "—")}</td><td>${esc(r.dispatch ? r.dispatch.driverName + (r.dispatch.emtName ? " / " + r.dispatch.emtName : "") : "")}</td><td>${reqPill(r.status)}</td><td>${esc(mins(r.times.dispatchedAt, Date.now()))}</td><td>${esc(hospName(r.destHospitalId) || "Not set")}</td></tr>`)) : empty("No active dispatches")}</div>
      <div class="a108-grid2">
        <div class="a108-card"><h3>Recent emergency requests</h3>${recent.length ? table(["Request", "Time", "Category", "Priority", "Status"], recent.map(r => `<tr><td>${linkReq(r.id)}</td><td>${esc(dt(r.createdAt))}</td><td>${esc(catL(r.category))}</td><td>${prioPill(r.priority)}</td><td>${reqPill(r.status)}</td></tr>`)) : empty("No requests yet", can("request.create") ? btn("+ New emergency request", "newReq", "", "pri sm") : "")}</div>
        <div class="a108-card"><h3>Fleet status summary</h3>${noFleet ? empty("No ambulances") : table(["Ambulance", "Type", "Base", "Status"], fl.slice(0, 8).map(x => `<tr><td><b>${esc(x.regNo)}</b>${x.training ? " " + pill("TRAINING DATA", "mute") : ""}</td><td>${esc(x.type)}</td><td>${esc(x.base)}</td><td>${ambPill(x.status)}${x.docIssues.length ? " " + pill("Docs expired", "crit-soft") : ""}</td></tr>`)) + (fl.length > 8 ? btn("View all " + fl.length, "tab", 'data-v="fleet"', "sm ghost") : "")}</div>
      </div>
      ${rp ? `<div class="a108-card"><h3>Emergency activity — last 14 days</h3>${rp.daily.some(d => d.total) ? barChart(rp.daily.map(d => ({ label: d.key, short: d.key.slice(8), value: d.total })), { label: "Requests per day, last 14 days", unit: "requests" }) : empty("No requests in the last 14 days")}</div>` : ""}`;
  }
  const linkReq = id => `<button type="button" class="a108-link" data-act="viewReq" data-id="${esc(id)}">${esc(id)}</button>`;

  function reqFilters(key, extra) {
    const f = U.f[key] || (U.f[key] = {});
    return `<div class="a108-filters" role="search">
      <label class="a108-fl grow"><span>Search</span><input id="a108-q-${key}" data-filter="${key}" data-fk="q" value="${esc(f.q || "")}" placeholder="ID, patient, phone, place, PIN"></label>
      <label class="a108-fl"><span>Status</span><select data-filter="${key}" data-fk="status">${opts([["ACTIVE", "All active"]].concat(Object.keys(C.REQ_STATUS).map(k => [k, C.REQ_STATUS[k]])), f.status, "All")}</select></label>
      <label class="a108-fl"><span>Priority</span><select data-filter="${key}" data-fk="priority">${opts(C.PRIORITIES.map(p => [p[0], p[1]]), f.priority, "All")}</select></label>
      <label class="a108-fl"><span>Category</span><select data-filter="${key}" data-fk="category">${opts(C.CATEGORIES, f.category, "All")}</select></label>
      <label class="a108-fl"><span>District</span><input id="a108-d-${key}" data-filter="${key}" data-fk="district" value="${esc(f.district || "")}" placeholder="Any"></label>
      ${extra || ""}${btn("Clear", "clearF", `data-k="${key}"`, "sm ghost")}</div>`;
  }
  function vRequests() {
    const a = actor(), f = U.f.req || {}, list = E.listRequests(a, f), rows = slice("req", list);
    return `<div class="a108-h"><h2>Emergency requests</h2>${can("request.create") ? btn("+ New emergency request", "newReq", "", "pri") : ""}</div>
      <div class="a108-alert info a108-sm">Do not delay real help while using this screen. If the caller has not yet reached 108, tell them to <a href="tel:108">call 108</a> now.</div>
      ${reqFilters("req")}
      ${list.length ? table(["Request", "Registered", "Priority", "Category", "Patient", "Pickup", "Status", ""], rows.map(r => `<tr class="${r.priority === "CRITICAL" && !C.TERMINAL_REQ.includes(r.status) ? "a108-critrow" : ""}"><td>${linkReq(r.id)}${r.possibleDuplicateOf && r.possibleDuplicateOf.length ? " " + pill("Similar call", "warn") : ""}${r.needsReassignment && !C.TERMINAL_REQ.includes(r.status) ? " " + pill("Needs reassignment", "warn") : ""}</td><td>${esc(dt(r.createdAt))}</td><td>${prioPill(r.priority)}</td><td>${esc(catL(r.category))}</td><td>${esc(r.patientName || "(unknown)")}${r.patientAge != null ? ", " + esc(r.patientAge) : ""}<div class="a108-sm a108-muted">${esc(r.contact)}</div></td><td>${esc([r.pickup.address, r.pickup.district].filter(Boolean).join(", "))}</td><td>${reqPill(r.status)}</td><td>${btn("View", "viewReq", `data-id="${esc(r.id)}"`, "sm")}</td></tr>`)) + pager("req", list.length) : empty(Object.keys(f).some(k => f[k]) ? "No requests match these filters" : "No emergency requests yet", can("request.create") ? btn("+ New emergency request", "newReq", "", "pri sm") : "")}`;
  }
  function vDispatch() {
    const a = actor(), pend = E.listRequests(a, { status: "PENDING" }), act = E.listRequests(a, { status: "ACTIVE" }), fl = E.listAmbulances(a).filter(x => x.status === "AVAILABLE");
    const ret = E.listAmbulances(a).filter(x => x.status === "RETURNING");
    return `<div class="a108-h"><h2>Dispatch board</h2>${can("request.create") ? btn("+ New emergency request", "newReq", "", "pri") : ""}</div>
      <p class="a108-muted a108-sm">Ambulances are chosen manually by the dispatcher. Automatic nearest-ambulance selection is not offered because no verified live GPS or road-routing service is connected.</p>
      <div class="a108-board">
        <section class="a108-col"><h3>Waiting for dispatch <span class="a108-count">${pend.length}</span></h3>${pend.length ? pend.map(r => `<div class="a108-tile ${r.priority === "CRITICAL" ? "crit" : ""}">${prioPill(r.priority)} ${r.needsReassignment ? pill("Ambulance broke down", "warn") : ""}<div><b>${linkReq(r.id)}</b> · ${esc(catL(r.category))}</div><div class="a108-sm">${esc([r.pickup.address, r.pickup.city, r.pickup.district].filter(Boolean).join(", "))}</div><div class="a108-sm a108-muted">Waiting ${esc(mins(r.createdAt, Date.now()))} · ${esc(r.patients)} patient${r.patients > 1 ? "s" : ""}</div><div class="a108-row">${btn("Assign ambulance", "assign", `data-id="${esc(r.id)}"`, "pri sm")}${btn("Escalate", "escalate", `data-id="${esc(r.id)}"`, "sm")}</div></div>`).join("") : empty("No requests waiting")}</section>
        <section class="a108-col"><h3>Active dispatches <span class="a108-count">${act.length}</span></h3>${act.length ? act.map(r => tripTile(r)).join("") : empty("No active dispatches")}</section>
        <section class="a108-col"><h3>Available ambulances <span class="a108-count">${fl.length}</span></h3>${fl.length ? fl.map(x => `<div class="a108-tile"><b>${esc(x.regNo)}</b> · ${esc(x.type)}<div class="a108-sm">${esc(x.base)}, ${esc(x.district)}</div><div class="a108-sm a108-muted">${esc(x.driver ? "Driver: " + x.driver.name : "No home driver")} · ${esc(x.emt ? "EMT: " + x.emt.name : "No home EMT")}</div>${x.docIssues.length ? pill("Docs expired: " + x.docIssues.join(", "), "crit-soft") : ""}${x.serviceOverdue ? pill("Service overdue", "warn") : ""}</div>`).join("") : empty("No ambulance available", "Check maintenance and returning vehicles.")}
          ${ret.length ? `<h3>Returning <span class="a108-count">${ret.length}</span></h3>` + ret.map(x => `<div class="a108-tile"><b>${esc(x.regNo)}</b> ${ambPill(x.status)}<div class="a108-row">${can("fleet.release") ? btn("Mark available", "release", `data-id="${esc(x.id)}"`, "sm") : ""}</div></div>`).join("") : ""}</section>
      </div>`;
  }
  function stageButtons(r) {
    const next = { DISPATCHED: "EN_ROUTE", EN_ROUTE: "AT_SCENE", AT_SCENE: "PATIENT_ONBOARD", PATIENT_ONBOARD: "TRANSPORTING", TRANSPORTING: "AT_HOSPITAL" }[r.status];
    const lbl = { EN_ROUTE: "Crew left base", AT_SCENE: "Arrived at pickup", PATIENT_ONBOARD: "Patient picked up", TRANSPORTING: "Left for hospital", AT_HOSPITAL: "Arrived at hospital" };
    let s = "";
    if (next && can("trip.update")) s += btn("→ " + lbl[next], "stage", `data-id="${esc(r.id)}" data-s="${next}"`, "pri sm");
    if ((r.status === "AT_HOSPITAL" || r.status === "AT_SCENE") && can("request.complete")) s += btn(r.status === "AT_SCENE" ? "Close at scene" : "✓ Complete", "complete", `data-id="${esc(r.id)}"`, r.status === "AT_HOSPITAL" ? "pri sm" : "sm");
    return s;
  }
  function tripTile(r) {
    const d = r.dispatch, k = C.STAGE_ORDER.indexOf(r.status);
    return `<div class="a108-tile ${r.priority === "CRITICAL" ? "crit" : ""}">${prioPill(r.priority)} ${reqPill(r.status)}<div><b>${linkReq(r.id)}</b> · ${esc(catL(r.category))}</div>
      <div class="a108-sm">🚑 ${esc(d ? d.regNo : "—")} · ${esc(d ? d.driverName : "")}${d && d.emtName ? " / " + esc(d.emtName) : ""}</div>
      <div class="a108-sm">🏥 ${r.destHospitalId ? esc(hospName(r.destHospitalId)) + (r.hospitalConfirm ? " " + pill(r.hospitalConfirm.decision === "ACCEPTED" ? "Confirmed" : "Declined", r.hospitalConfirm.decision === "ACCEPTED" ? "ok" : "crit-soft") : " " + pill("Awaiting confirmation", "mute")) : '<span class="a108-muted">Destination not set</span>'}</div>
      <ol class="a108-steps" aria-label="Trip progress">${["Dispatched"].concat(C.STAGE_ORDER.map(s => C.REQ_STATUS[s])).map((s, i) => `<li class="${i <= k + 1 ? "done" : ""}">${esc(s)}</li>`).join("")}</ol>
      <div class="a108-row">${stageButtons(r)}${btn("Details", "viewReq", `data-id="${esc(r.id)}"`, "sm ghost")}</div></div>`;
  }
  function vMine() {
    const a = actor(), mine = E.myAssignments(a), past = E.listRequests(a).filter(r => C.TERMINAL_REQ.includes(r.status));
    return `<div class="a108-h"><h2>My trips</h2><span class="a108-muted a108-sm">${esc(a.name || "")}</span></div>
      ${mine.length ? mine.map(r => `<div class="a108-card">${tripTile(r)}<dl class="a108-dl"><dt>Patient</dt><dd>${esc(r.patientName || "(unknown)")}${r.patientAge != null ? ", " + esc(r.patientAge) : ""} · ${esc(r.patients)} patient(s)</dd><dt>Caller</dt><dd><a href="tel:${esc(r.contact)}">${esc(r.contact)}</a></dd><dt>Pickup</dt><dd>${esc([r.pickup.address, r.pickup.landmark, r.pickup.city, r.pickup.district, r.pickup.pin].filter(Boolean).join(", "))}</dd><dt>Notes</dt><dd>${esc(r.info || "—")}</dd></dl>
        <div class="a108-row">${a.role === "emt" && ["PATIENT_ONBOARD", "TRANSPORTING", "AT_HOSPITAL"].includes(r.status) ? btn(r.handover ? "Update clinical handover" : "Record clinical handover", "handover", `data-id="${esc(r.id)}"`, "sm") : ""}${a.role === "driver" ? btn("Share device location", "devLoc", `data-id="${esc(r.dispatch.ambulanceId)}"`, "sm") + btn("Report breakdown", "breakdown", `data-id="${esc(r.dispatch.ambulanceId)}"`, "sm warn") : ""}</div></div>`).join("") : empty("No active trip assigned to you")}
      ${a.role === "driver" ? (() => { const ret = E.listAmbulances(a).filter(x => x.status === "RETURNING" && E._read().dispatches.some(d => d.ambulanceId === x.id && d.driverId === a.staffId)); return ret.length ? `<div class="a108-card"><h3>Returning to base</h3>${ret.map(x => `<div class="a108-row"><b>${esc(x.regNo)}</b>${btn("Back at base — mark available", "release", `data-id="${esc(x.id)}"`, "sm")}</div>`).join("")}</div>` : ""; })() : ""}
      <div class="a108-card"><h3>Past trips</h3>${past.length ? table(["Request", "Date", "Category", "Status"], past.slice(0, 20).map(r => `<tr><td>${linkReq(r.id)}</td><td>${esc(dt(r.createdAt))}</td><td>${esc(catL(r.category))}</td><td>${reqPill(r.status)}</td></tr>`)) : empty("No past trips")}</div>`;
  }
  function vIncoming() {
    const a = actor(), list = E.incomingTransfers(a), h = a.hospitalId ? E.lookup("hospitals", a.hospitalId) : null;
    return `<div class="a108-h"><h2>Incoming transfers</h2><span class="a108-muted a108-sm">${esc(h ? h.name : "")}</span></div>
      <p class="a108-muted a108-sm">Patients the dispatch centre is bringing to your hospital. Record whether the emergency department can receive them. Bed availability is not tracked here because no verified hospital capacity feed is connected.</p>
      ${list.length ? list.map(r => `<div class="a108-card">${prioPill(r.priority)} ${reqPill(r.status)} <b>${esc(r.id)}</b> · ${esc(catL(r.category))}
        <dl class="a108-dl"><dt>Patient</dt><dd>${esc(r.patientName || "(unknown)")}${r.patientAge != null ? ", " + esc(r.patientAge) : ""} · ${esc(r.patients)} patient(s)</dd><dt>Ambulance</dt><dd>${esc(r.dispatch ? r.dispatch.regNo + " · " + r.dispatch.driverName + (r.dispatch.emtName ? " / " + r.dispatch.emtName : "") : "Not yet assigned")}</dd><dt>Picked up</dt><dd>${esc(dt(r.times.pickupAt))}</dd><dt>Arrived</dt><dd>${esc(dt(r.times.hospitalAt))}</dd><dt>Clinical handover</dt><dd>${esc(r.handover ? r.handover.note + " — " + r.handover.by : "Not recorded")}</dd><dt>Your confirmation</dt><dd>${r.hospitalConfirm ? pill(r.hospitalConfirm.decision, r.hospitalConfirm.decision === "ACCEPTED" ? "ok" : "crit-soft") + " " + esc(r.hospitalConfirm.by + " · " + dt(r.hospitalConfirm.at)) : "Not yet"}</dd></dl>
        ${r.status !== "COMPLETED" ? btn(r.hospitalConfirm ? "Update confirmation" : "Record receiving confirmation", "hconfirm", `data-id="${esc(r.id)}"`, "pri sm") : ""}</div>`).join("") : empty("No incoming transfers")}`;
  }

  /* ---------------------------- tracking -------------------------- */
  function vTrack() {
    const a = actor(), cfg = loadCfg(), fl = E.listAmbulances(a), act = can("request.viewAll") ? E.listRequests(a, { status: "ACTIVE" }) : E.myAssignments(a);
    const stale = (E.settings().staleLocationMin || 5) * 60000;
    const sel = fl.find(x => x.id === U.trackSel) || null, selReq = sel && sel.activeDispatch ? act.find(r => r.id === sel.activeDispatch.requestId) : null;
    const pts = [];
    fl.forEach(x => { if (x.location) pts.push({ k: "amb", id: x.id, lat: x.location.lat, lon: x.location.lon, label: x.regNo, on: !!x.activeDispatch, sel: sel && sel.id === x.id, sim: x.location.source === "SIMULATED" }); });
    act.forEach(r => { if (r.pickup.lat != null) pts.push({ k: "pick", id: r.id, lat: r.pickup.lat, lon: r.pickup.lon, label: r.id }); const h = r.destHospitalId && E.lookup("hospitals", r.destHospitalId); if (h && h.lat != null) pts.push({ k: "hosp", id: h.id, lat: h.lat, lon: h.lon, label: h.name }); });
    let route = null;
    if (sel && sel.location && selReq) {
      const toHosp = ["PATIENT_ONBOARD", "TRANSPORTING", "AT_HOSPITAL"].includes(selReq.status), h = selReq.destHospitalId && E.lookup("hospitals", selReq.destHospitalId);
      const tgt = toHosp ? (h && h.lat != null ? { lat: h.lat, lon: h.lon } : null) : (selReq.pickup.lat != null ? { lat: selReq.pickup.lat, lon: selReq.pickup.lon } : null);
      if (tgt) route = [sel.location, tgt];
    }
    const mode = cfg.trackingUrl ? "API" : "SIMULATED";
    return `<div class="a108-h"><h2>Live tracking</h2><span>${mode === "SIMULATED" ? pill("SIMULATION MODE — NOT REAL GPS", "warn") : pill("Tracking API configured", "info")}</span></div>
      <div class="a108-alert ${mode === "SIMULATED" ? "warn" : "info"} a108-sm">${mode === "SIMULATED" ? "No GPS hardware, tracking API or map service is connected. Positions marked <b>SIMULATED</b> are generated for training and do not show where any real vehicle is." : "Positions come from the configured tracking API. Positions it does not supply are not invented."} ETA is not shown: no road-routing service is connected, and the dashed line is a straight line, not a road route.</div>
      ${U.trackMsg ? `<div class="a108-alert warn" role="alert">${esc(U.trackMsg)}</div>` : ""}
      <div class="a108-row">${btn("↻ Refresh locations", "trackRefresh", "", "sm")}${mode === "SIMULATED" && can("location.update") ? btn(U.sim.on ? "⏸ Stop simulation" : "▶ Run simulation (training)", "simToggle", "", "sm") : ""}
        <label class="a108-fl"><span>Ambulance</span><select data-act="trackSel"><option value="">All</option>${fl.map(x => `<option value="${esc(x.id)}"${U.trackSel === x.id ? " selected" : ""}>${esc(x.regNo + " — " + C.AMB_STATUS[x.status])}</option>`).join("")}</select></label></div>
      <div class="a108-trackgrid"><div class="a108-card a108-mapcard">${mapSVG(pts, route)}<div class="a108-legend a108-sm"><span><i class="a108-mk amb"></i>Ambulance</span><span><i class="a108-mk pick"></i>Pickup (GPS given with consent)</span><span><i class="a108-mk hosp"></i>Destination hospital</span><span><i class="a108-mk rt"></i>Straight line (not a road route)</span></div></div>
      <div class="a108-card"><h3>Vehicles</h3>${fl.length ? fl.map(x => `<button type="button" class="a108-vrow ${U.trackSel === x.id ? "on" : ""}" data-act="trackPick" data-id="${esc(x.id)}"><b>${esc(x.regNo)}</b> ${ambPill(x.status)}<span class="a108-sm">${x.location ? `${x.location.source === "SIMULATED" ? '<span class="a108-sim">SIMULATED POSITION</span> ' : esc(C.LOC_SOURCES[x.location.source]) + " · "}Last update ${esc(hmAgo(x.location.at))}${Date.now() - x.location.at > stale ? ' <span class="a108-stale">STALE</span>' : ""}` : "No location data"}</span>${x.activeDispatch ? `<span class="a108-sm">On ${esc(x.activeDispatch.requestId)}</span>` : ""}</button>`).join("") : empty("No ambulances")}
      ${selReq ? `<h3>Active dispatch</h3><dl class="a108-dl"><dt>Request</dt><dd>${linkReq(selReq.id)} ${reqPill(selReq.status)}</dd><dt>Pickup</dt><dd>${esc(selReq.pickup.address)}${selReq.pickup.lat == null ? " (no GPS)" : ""}</dd><dt>Hospital</dt><dd>${esc(hospName(selReq.destHospitalId) || "Not set")}</dd><dt>ETA</dt><dd>Not available — no routing service connected</dd></dl>` : ""}</div></div>`;
  }
  function mapSVG(pts, route) {
    if (!pts.length) return empty("No location data available", "Ambulances have no recorded position and no active pickup has GPS coordinates.");
    const W = 760, H = 440, P = 40;
    let la0 = Math.min(...pts.map(p => p.lat)), la1 = Math.max(...pts.map(p => p.lat)), lo0 = Math.min(...pts.map(p => p.lon)), lo1 = Math.max(...pts.map(p => p.lon));
    if (la1 - la0 < 0.02) { la0 -= 0.02; la1 += 0.02; } if (lo1 - lo0 < 0.02) { lo0 -= 0.02; lo1 += 0.02; }
    const padLa = (la1 - la0) * 0.08, padLo = (lo1 - lo0) * 0.08; la0 -= padLa; la1 += padLa; lo0 -= padLo; lo1 += padLo;
    const sx = Math.min((W - 2 * P) / (lo1 - lo0), (H - 2 * P) / (la1 - la0));
    const X = lo => P + (lo - lo0) * sx + ((W - 2 * P) - (lo1 - lo0) * sx) / 2, Y = la => H - P - (la - la0) * sx - ((H - 2 * P) - (la1 - la0) * sx) / 2;
    let s = `<svg class="a108-map" viewBox="0 0 ${W} ${H}" role="img" aria-label="Schematic position map (not a street map)"><rect x="0" y="0" width="${W}" height="${H}" class="a108-mapbg"/>`;
    for (let i = 0; i <= 4; i++) { const lo = lo0 + (lo1 - lo0) * i / 4, la = la0 + (la1 - la0) * i / 4; s += `<line x1="${X(lo)}" x2="${X(lo)}" y1="0" y2="${H}" class="a108-grid"/><text x="${X(lo) + 3}" y="${H - 6}" class="a108-ax">${lo.toFixed(2)}°E</text><line y1="${Y(la)}" y2="${Y(la)}" x1="0" x2="${W}" class="a108-grid"/><text x="4" y="${Y(la) - 3}" class="a108-ax">${la.toFixed(2)}°N</text>`; }
    if (route) s += `<line x1="${X(route[0].lon)}" y1="${Y(route[0].lat)}" x2="${X(route[1].lon)}" y2="${Y(route[1].lat)}" class="a108-route"/>`;
    pts.forEach(p => {
      const x = X(p.lon), y = Y(p.lat);
      if (p.k === "amb") s += `<g class="a108-pt amb ${p.on ? "on" : ""} ${p.sel ? "sel" : ""}" data-act="trackPick" data-id="${esc(p.id)}"><rect x="${x - 7}" y="${y - 7}" width="14" height="14" rx="3"/><text x="${x + 10}" y="${y + 4}">${esc(p.label)}${p.sim ? " (sim)" : ""}</text><title>${esc(p.label)}${p.sim ? " — SIMULATED position" : ""}</title></g>`;
      else if (p.k === "pick") s += `<g class="a108-pt pick"><circle cx="${x}" cy="${y}" r="7"/><text x="${x + 10}" y="${y + 4}">${esc(p.label)}</text><title>Pickup ${esc(p.label)}</title></g>`;
      else s += `<g class="a108-pt hosp"><path d="M${x - 7} ${y - 2.5}h4.5v-4.5h5v4.5h4.5v5h-4.5v4.5h-5v-4.5h-4.5z"/><text x="${x + 10}" y="${y + 4}">${esc(p.label.slice(0, 32))}</text><title>${esc(p.label)}</title></g>`;
    });
    return s + `<text x="${W - 8}" y="16" text-anchor="end" class="a108-ax">Schematic — not a street map</text></svg>`;
  }
  function simTargets() {
    const db = E._read(), out = [];
    db.dispatches.filter(d => d.status === "ACTIVE").forEach(d => {
      const a = db.ambulances.find(x => x.id === d.ambulanceId), r = db.requests.find(x => x.id === d.requestId); if (!a || !r || !a.location) return;
      const toH = ["PATIENT_ONBOARD", "TRANSPORTING", "AT_HOSPITAL"].includes(r.status), h = r.destHospitalId && db.hospitals.find(x => x.id === r.destHospitalId);
      const to = toH ? (h && h.lat != null ? { lat: h.lat, lon: h.lon } : null) : (r.pickup.lat != null ? { lat: r.pickup.lat, lon: r.pickup.lon } : null);
      if (to) out.push({ ambulanceId: a.id, from: { lat: a.location.lat, lon: a.location.lon }, to });
    });
    return out;
  }
  function simStep() {
    const prov = PV.SimulatedProvider(), moves = prov.step(simTargets(), 0.3);
    let n = 0; moves.forEach(m => { try { E.updateLocation(actor(), m.ambulanceId, { lat: m.lat, lon: m.lon, source: "SIMULATED" }); n++; } catch (e) {} });
    return n;
  }

  /* ---------------------------- fleet ----------------------------- */
  function vFleet() {
    const a = actor(), f = U.f.fleet || (U.f.fleet = {}), list = E.listAmbulances(a, f), rows = slice("fleet", list);
    return `<div class="a108-h"><h2>Fleet register</h2>${can("fleet.manage") ? btn("+ Add ambulance", "ambForm", "", "pri") : ""}</div>
      <div class="a108-filters"><label class="a108-fl grow"><span>Search</span><input id="a108-q-fleet" data-filter="fleet" data-fk="q" value="${esc(f.q || "")}" placeholder="ID, registration, base, model"></label><label class="a108-fl"><span>Status</span><select data-filter="fleet" data-fk="status">${opts(Object.keys(C.AMB_STATUS).map(k => [k, C.AMB_STATUS[k]]), f.status, "All")}</select></label><label class="a108-fl"><span>District</span><input id="a108-d-fleet" data-filter="fleet" data-fk="district" value="${esc(f.district || "")}"></label><label class="a108-chk"><input type="checkbox" data-filter="fleet" data-fk="includeArchived" ${f.includeArchived ? "checked" : ""}> Show archived</label></div>
      ${list.length ? table(["Ambulance", "Type / category", "Base", "Crew (home)", "Status", "Documents & service", ""], rows.map(x => `<tr><td><b>${esc(x.regNo)}</b><div class="a108-sm a108-muted">${esc(x.id)} · ${esc(x.model)}</div>${x.training ? pill("TRAINING DATA", "mute") : ""}${x.archived ? pill("Archived", "mute") : ""}</td><td>${esc(x.type)}<div class="a108-sm a108-muted">${esc(x.category)}</div></td><td>${esc(x.base)}<div class="a108-sm a108-muted">${esc(x.district)}, ${esc(x.state)}</div></td><td class="a108-sm">${x.driver ? esc(x.driver.name) + " · " + esc(x.driver.phone) : "—"}<br>${x.emt ? esc(x.emt.name) + " · " + esc(x.emt.phone) : "—"}</td><td>${ambPill(x.status)}${x.activeDispatch ? `<div class="a108-sm">${linkReq(x.activeDispatch.requestId)}</div>` : ""}</td>
        <td class="a108-sm">${x.docIssues.map(i => pill(i, "crit-soft")).join(" ")}${x.serviceOverdue ? pill("Service overdue", "warn") : ""}${x.dueSoon.length ? pill(x.dueSoon.length + " due ≤30 days", "warn") : ""}${!x.docIssues.length && !x.serviceOverdue && !x.dueSoon.length ? pill("Valid", "ok") : ""}<div class="a108-muted">Next service ${esc(x.nextServiceDue || "—")}</div><div class="a108-muted">Equipment: ${esc(C.EQUIPMENT.filter(e => x.equipment && x.equipment[e[0]]).map(e => e[1]).join(", ") || "none recorded")}</div></td>
        <td class="a108-acts">${x.archived ? "" : fleetActions(x)}</td></tr>`)) + pager("fleet", list.length) : empty("No ambulances", can("fleet.manage") ? btn("+ Add ambulance", "ambForm", "", "pri sm") : "")}`;
  }
  function fleetActions(x) {
    let s = "";
    if (can("fleet.manage")) s += btn("Edit", "ambForm", `data-id="${esc(x.id)}"`, "sm");
    if (can("fleet.status") && !x.activeDispatch) {
      if (!["MAINTENANCE", "OUT_OF_SERVICE"].includes(x.status)) s += btn("Maintenance", "ambStatus", `data-id="${esc(x.id)}" data-s="MAINTENANCE"`, "sm") + btn("Out of service", "ambStatus", `data-id="${esc(x.id)}" data-s="OUT_OF_SERVICE"`, "sm");
      if (["MAINTENANCE", "OUT_OF_SERVICE"].includes(x.status)) s += btn("Return to service", "ambStatus", `data-id="${esc(x.id)}" data-s="AVAILABLE"`, "sm");
    }
    if (x.status === "RETURNING" && can("fleet.release")) s += btn("Mark available", "release", `data-id="${esc(x.id)}"`, "sm");
    if (can("fleet.breakdown") && !["MAINTENANCE", "OUT_OF_SERVICE"].includes(x.status)) s += btn("Report breakdown", "breakdown", `data-id="${esc(x.id)}"`, "sm warn");
    if (can("fleet.manage") && !x.activeDispatch) s += btn("Archive", "archiveAmb", `data-id="${esc(x.id)}"`, "sm ghost");
    return s;
  }
  /* ---------------------------- staff ----------------------------- */
  function vStaff() {
    const a = actor(), k = U.subStaff, f = U.f.staff || (U.f.staff = {}), list = E.listStaff(a, Object.assign({ kind: k }, f)), rows = slice("staff" + k, list);
    return `<div class="a108-h"><h2>Drivers &amp; EMTs</h2>${can("staff.manage") ? btn("+ Add " + (k === "DRIVER" ? "driver" : "EMT"), "staffForm", `data-kind="${k}"`, "pri") : ""}</div>
      <div class="a108-seg" role="tablist">${btn("Drivers", "subStaff", `data-v="DRIVER" aria-pressed="${k === "DRIVER"}"`, k === "DRIVER" ? "on sm" : "sm")}${btn("EMTs", "subStaff", `data-v="EMT" aria-pressed="${k === "EMT"}"`, k === "EMT" ? "on sm" : "sm")}</div>
      ${can("staff.sensitive") ? "" : `<div class="a108-alert info a108-sm">Contact and licence numbers are masked for your role.</div>`}
      <div class="a108-filters"><label class="a108-fl grow"><span>Search</span><input id="a108-q-staff" data-filter="staff" data-fk="q" value="${esc(f.q || "")}" placeholder="ID or name"></label><label class="a108-chk"><input type="checkbox" data-filter="staff" data-fk="includeArchived" ${f.includeArchived ? "checked" : ""}> Show archived</label></div>
      ${list.length ? table(k === "DRIVER" ? ["Staff ID", "Name", "Contact", "Licence no.", "Licence expiry", "Home ambulance", "Duty", "Availability", ""] : ["Staff ID", "Name", "Contact", "Qualification", "Certification valid until", "Home ambulance", "Duty", "Availability", ""], rows.map(s => {
        const amb = s.assignedAmbulanceId ? E.lookup("ambulances", s.assignedAmbulanceId) : null;
        return `<tr><td>${esc(s.id)}${s.training ? " " + pill("TRAINING DATA", "mute") : ""}</td><td><b>${esc(s.name)}</b></td><td>${esc(s.phone)}</td><td>${esc(k === "DRIVER" ? s.licenceNo : s.qualification)}</td><td>${esc(k === "DRIVER" ? s.licenceExpiry : s.certValidUntil)} ${s.docExpired ? pill("Expired", "crit-soft") : ""}</td><td>${esc(amb ? amb.regNo : "—")}</td><td>${pill(C.DUTY[s.duty], s.duty === "ON_DUTY" ? "ok" : "mute")}</td><td>${s.archived ? pill("Archived", "mute") : s.available ? pill("Available", "ok") : pill("Unavailable: " + s.unavailableReasons.join(", "), "warn")}</td>
          <td class="a108-acts">${s.archived ? "" : (can("staff.duty") ? `<select data-act="duty" data-id="${esc(s.id)}" aria-label="Duty status for ${esc(s.name)}">${opts(Object.keys(C.DUTY).map(d => [d, C.DUTY[d]]), s.duty)}</select>` : "") + (can("staff.manage") ? btn("Edit", "staffForm", `data-id="${esc(s.id)}"`, "sm") + btn("Archive", "archiveStaff", `data-id="${esc(s.id)}"`, "sm ghost") : "")}</td></tr>`;
      })) + pager("staff" + k, list.length) : empty("No " + (k === "DRIVER" ? "drivers" : "EMTs") + " registered")}`;
  }
  /* ---------------------------- hospitals ------------------------- */
  function vHospitals() {
    const a = actor(), f = U.f.hosp || (U.f.hosp = {}), list = E.listHospitals(a, f), rows = slice("hosp", list);
    const reg = CFG.hospitalRegistry ? 1 : 0;
    return `<div class="a108-h"><h2>Hospital coordination</h2><div class="a108-row">${can("hospital.manage") && reg ? btn("Import from portal facility registry", "importHosp", "", "") : ""}${can("hospital.manage") ? btn("+ Add hospital", "hospForm", "", "pri") : ""}</div></div>
      <p class="a108-muted a108-sm">Emergency-department status shows "Not verified" unless a named person has confirmed it. Bed capacity is not shown, because no verified hospital capacity feed is connected.</p>
      <div class="a108-filters"><label class="a108-fl grow"><span>Search</span><input id="a108-q-hosp" data-filter="hosp" data-fk="q" value="${esc(f.q || "")}" placeholder="Name, address, district"></label><label class="a108-fl"><span>District</span><input id="a108-d-hosp" data-filter="hosp" data-fk="district" value="${esc(f.district || "")}"></label></div>
      ${list.length ? table(["Hospital", "Address", "District / state", "Emergency contact", "Emergency dept.", "Services", "Incoming", ""], rows.map(h => `<tr><td><b>${esc(h.name)}</b><div class="a108-sm a108-muted">${esc(h.id)}${h.source === "registry" ? " · from facility registry" : ""}</div></td><td class="a108-sm">${esc(h.address)}</td><td>${esc(h.district)}<div class="a108-sm a108-muted">${esc(h.state)}</div></td><td>${h.phone ? `<a href="tel:${esc(h.phone)}">${esc(h.phone)}</a>` : '<span class="a108-muted">Not recorded</span>'}</td><td>${h.edStatus === "VERIFIED_OPEN" ? pill("Open (verified)", "ok") : h.edStatus === "VERIFIED_CLOSED" ? pill("Closed (verified)", "crit-soft") : pill("Not verified", "mute")}${h.verifiedBy ? `<div class="a108-sm a108-muted">${esc(h.verifiedBy)} · ${esc(dt(h.verifiedAt))}</div>` : ""}</td><td class="a108-sm">${esc(h.services || "—")}${h.services ? (h.servicesVerified ? " " + pill("verified", "ok") : " " + pill("not verified", "mute")) : ""}</td><td>${h.incoming ? pill(h.incoming + " on the way", "info") : "0"}</td><td class="a108-acts">${can("hospital.manage") && !h.archived ? btn("Edit", "hospForm", `data-id="${esc(h.id)}"`, "sm") + btn("Archive", "archiveHosp", `data-id="${esc(h.id)}"`, "sm ghost") : ""}</td></tr>`)) + pager("hosp", list.length) : empty("No hospitals recorded", can("hospital.manage") ? "Add hospitals manually" + (reg ? " or import them from the portal's facility registry." : ".") : "")}
      ${can("hospital.confirm") && actor().role !== "hospital" ? (() => { const inc = E.incomingTransfers(a).filter(r => r.status !== "COMPLETED"); return `<div class="a108-card"><h3>Transfers awaiting receiving confirmation</h3>${inc.length ? table(["Request", "Hospital", "Status", "Confirmation", ""], inc.map(r => `<tr><td>${linkReq(r.id)}</td><td>${esc(hospName(r.destHospitalId))}</td><td>${reqPill(r.status)}</td><td>${r.hospitalConfirm ? pill(r.hospitalConfirm.decision, r.hospitalConfirm.decision === "ACCEPTED" ? "ok" : "crit-soft") : pill("Pending", "mute")}</td><td>${btn("Record", "hconfirm", `data-id="${esc(r.id)}"`, "sm")}</td></tr>`)) : empty("None")}</div>`; })() : ""}`;
  }
  /* ---------------------------- history --------------------------- */
  function vHistory() {
    const a = actor(), f = U.f.hist || (U.f.hist = {}), list = E.history(a, f), rows = slice("hist", list);
    let ambs = []; try { ambs = can("fleet.view") ? E.listAmbulances(a, { includeArchived: true }) : []; } catch (e) {}
    const extra = `<label class="a108-fl"><span>From</span><input type="date" data-filter="hist" data-fk="from" value="${esc(f.from || "")}"></label><label class="a108-fl"><span>To</span><input type="date" data-filter="hist" data-fk="to" value="${esc(f.to || "")}"></label>${ambs.length ? `<label class="a108-fl"><span>Ambulance</span><select data-filter="hist" data-fk="ambulanceId">${opts(ambs.map(x => [x.id, x.regNo]), f.ambulanceId, "All")}</select></label>` : ""}`;
    return `<div class="a108-h"><h2>Emergency request history</h2><div class="a108-row">${btn("Export CSV", "histCSV", "", "sm")}${btn("Print", "histPrint", "", "sm")}</div></div>
      ${reqFilters("hist", extra)}
      ${list.length ? table(["Request", "Patient", "Category", "Priority", "Pickup", "Ambulance", "Driver", "EMT", "Requested", "Dispatched", "Picked up", "At hospital", "Completed", "Final status"], rows.map(h => `<tr><td>${linkReq(h.id)}${h.reassignments ? " " + pill(h.reassignments + "× reassigned", "mute") : ""}</td><td>${esc(h.patient)}</td><td>${esc(h.category)}</td><td>${prioPill(C.PRIORITIES.find(p => p[1] === h.priority)[0])}</td><td class="a108-sm">${esc(h.pickup)}</td><td>${esc(h.ambulance || "—")}</td><td>${esc(h.driver || "—")}</td><td>${esc(h.emt || "—")}</td><td>${esc(dt(h.requestAt))}</td><td>${esc(dt(h.dispatchAt))}</td><td>${esc(dt(h.pickupAt))}</td><td>${esc(dt(h.hospitalAt))}</td><td>${esc(dt(h.completedAt))}</td><td>${reqPill(h.statusKey)}</td></tr>`), "a108-wide") + pager("hist", list.length) : empty("No records match")}`;
  }
  const HIST_COLS = [["id", "Request ID"], ["patient", "Patient"], ["category", "Category"], ["priority", "Priority"], ["pickup", "Pickup"], ["district", "District"], ["ambulance", "Ambulance"], ["driver", "Driver"], ["emt", "EMT"], [r => dts(r.requestAt), "Request time"], [r => dts(r.dispatchAt), "Dispatch time"], [r => dts(r.pickupAt), "Pickup time"], [r => dts(r.hospitalAt), "Hospital arrival"], [r => dts(r.completedAt), "Completion time"], ["status", "Final status"], ["reassignments", "Reassignments"]];
  /* ---------------------------- reports --------------------------- */
  function vReports() {
    const a = actor(), f = U.f.rep || (U.f.rep = {}), R = E.reports(a, f), M = E.metrics(a, f), per = R[U.repPeriod];
    const n = (v, u) => (v == null ? "—" : v + (u || ""));
    return `<div class="a108-h"><h2>Reports &amp; analytics</h2><div class="a108-row">${btn("Print report", "repPrint", "", "sm")}</div></div>
      <div class="a108-filters"><label class="a108-fl"><span>From</span><input type="date" data-filter="rep" data-fk="from" value="${esc(f.from || "")}"></label><label class="a108-fl"><span>To</span><input type="date" data-filter="rep" data-fk="to" value="${esc(f.to || "")}"></label>${btn("All time", "clearF", 'data-k="rep"', "sm ghost")}</div>
      <p class="a108-muted a108-sm">All figures are calculated from the records in this module. Nothing is estimated or filled in.</p>
      <div class="a108-kpis">${kpi(M.totalRequests, "Emergency requests")}${kpi(n(R.avgResponseMin, " min"), "Avg response (call→scene)", "", R.definitions.responseTime)}${kpi(n(R.avgDispatchDelayMin, " min"), "Avg dispatch delay", "", R.definitions.dispatchDelay)}${kpi(n(R.avgSceneToHospitalMin, " min"), "Avg pickup→hospital", "", R.definitions.sceneToHospital)}${kpi(n(R.completionRatePct, "%"), "Dispatch completion rate", "", R.definitions.completionRate)}${kpi(M.cancelled, "Cancelled")}</div>
      <details class="a108-card"><summary><b>How each figure is calculated</b></summary><dl class="a108-dl">${Object.keys(R.definitions).map(k => `<dt>${esc(k)}</dt><dd>${esc(R.definitions[k])}</dd>`).join("")}</dl></details>
      <div class="a108-card"><div class="a108-h"><h3>Emergency requests over time</h3><div class="a108-seg">${["daily", "weekly", "monthly"].map(p => btn(p[0].toUpperCase() + p.slice(1), "repPeriod", `data-v="${p}" aria-pressed="${U.repPeriod === p}"`, U.repPeriod === p ? "on sm" : "sm")).join("")}${btn("CSV", "repCSV", 'data-r="period"', "sm ghost")}</div></div>
        ${per.some(d => d.total) ? barChart(per.map(d => ({ label: d.key, short: U.repPeriod === "daily" ? d.key.slice(5) : U.repPeriod === "weekly" ? "wk " + d.key.slice(5) : d.key, value: d.total })), { label: U.repPeriod + " emergency requests", unit: "requests", rot: true }) : empty("No requests in this period")}
        <details><summary class="a108-sm">Show as table</summary>${table(["Period", "Total", "Completed", "Cancelled"], per.map(d => `<tr><td>${esc(d.key)}</td><td>${d.total}</td><td>${d.completed}</td><td>${d.cancelled}</td></tr>`))}</details></div>
      <div class="a108-grid2"><div class="a108-card"><div class="a108-h"><h3>Emergency category distribution</h3>${btn("CSV", "repCSV", 'data-r="category"', "sm ghost")}</div>${hbars(R.category.map(c => ({ label: c.label, value: c.total })))}</div>
        <div class="a108-card"><div class="a108-h"><h3>District-wise requests</h3>${btn("CSV", "repCSV", 'data-r="district"', "sm ghost")}</div>${R.district.length ? table(["District", "Total", "Completed", "Cancelled", "Avg response"], R.district.map(d => `<tr><td>${esc(d.district)}</td><td>${d.total}</td><td>${d.completed}</td><td>${d.cancelled}</td><td>${esc(n(d.avgResponseMin, " min"))}</td></tr>`)) : empty("No data")}</div></div>
      <div class="a108-card"><div class="a108-h"><h3>Utilisation by vehicle</h3>${btn("CSV", "repCSV", 'data-r="utilisation"', "sm ghost")}</div>${R.utilisation.length ? table(["Ambulance", "Type", "Status", "Trips", "Completed", "Busy minutes", "Utilisation"], R.utilisation.map(u => `<tr><td>${esc(u.regNo)}</td><td>${esc(u.type)}</td><td>${ambPill(u.status)}</td><td>${u.trips}</td><td>${u.completed}</td><td>${u.busyMin}</td><td>${u.utilisationPct}%</td></tr>`)) : empty("No ambulances")}</div>
      <div class="a108-card"><div class="a108-h"><h3>Cancelled requests</h3>${btn("CSV", "repCSV", 'data-r="cancelled"', "sm ghost")}</div>${R.cancelled.length ? table(["Request", "Cancelled", "District", "Category", "Reason"], R.cancelled.map(c => `<tr><td>${linkReq(c.id)}</td><td>${esc(dt(c.at))}</td><td>${esc(c.district)}</td><td>${esc(c.category)}</td><td>${esc(c.reason)}</td></tr>`)) : empty("No cancelled requests")}</div>
      <div class="a108-grid2"><div class="a108-card"><div class="a108-h"><h3>Vehicle maintenance</h3>${btn("CSV", "repCSV", 'data-r="maintenance"', "sm ghost")}</div>${R.maintenance.length ? table(["Record", "Ambulance", "Type", "Opened", "Closed", "Reason"], R.maintenance.slice(0, 50).map(m => `<tr><td>${esc(m.id)}</td><td>${esc(m.regNo)}</td><td>${esc(m.type)}</td><td>${esc(dt(m.openedAt))}</td><td>${m.closedAt ? esc(dt(m.closedAt)) : pill("Open", "warn")}</td><td class="a108-sm">${esc(m.reason)}</td></tr>`)) : empty("No maintenance records")}
        <h3>Due or expiring within 30 days</h3>${R.expiring.length ? table(["Ambulance", "Item", "Date", "Days"], R.expiring.map(x => `<tr><td>${esc(x.regNo)}</td><td>${esc({ nextServiceDue: "Service due", insuranceValidUntil: "Insurance", fitnessValidUntil: "Fitness certificate", registrationValidUntil: "Registration" }[x.item])}</td><td>${esc(x.date)}</td><td>${x.days < 0 ? pill("Expired " + -x.days + " d ago", "crit-soft") : x.days}</td></tr>`)) : empty("Nothing due")}</div>
        <div class="a108-card"><div class="a108-h"><h3>Staff duty report</h3>${btn("CSV", "repCSV", 'data-r="staff"', "sm ghost")}</div>${R.staff.length ? table(["Staff", "Role", "Duty", "Trips", "Completed", "Last trip", "Licence / cert."], R.staff.map(s => `<tr><td>${esc(s.name)}<div class="a108-sm a108-muted">${esc(s.id)}</div></td><td>${s.kind === "DRIVER" ? "Driver" : "EMT"}</td><td>${pill(C.DUTY[s.duty], s.duty === "ON_DUTY" ? "ok" : "mute")}</td><td>${s.trips}</td><td>${s.completed}</td><td>${esc(dt(s.lastTrip))}</td><td>${esc(s.docValidUntil)} ${s.docExpired ? pill("Expired", "crit-soft") : ""}</td></tr>`)) : empty("No staff")}</div></div>`;
  }
  function vAudit() {
    const a = actor(), f = U.f.audit || (U.f.audit = {}), list = E.auditLog(a, f), rows = slice("audit", list);
    return `<div class="a108-h"><h2>Audit log</h2>${btn("Export CSV", "auditCSV", "", "sm")}</div><p class="a108-muted a108-sm">Every change is recorded here with time, role and user. Entries cannot be edited or deleted from the module.</p>
      <div class="a108-filters"><label class="a108-fl grow"><span>Search</span><input id="a108-q-audit" data-filter="audit" data-fk="q" value="${esc(f.q || "")}" placeholder="Action, record ID or user"></label></div>
      ${list.length ? table(["Time", "User", "Role", "Action", "Record", "Details"], rows.map(x => `<tr><td>${esc(dts(x.at))}</td><td>${esc(x.by)}</td><td>${esc(C.roleLabel(x.role))}</td><td><code>${esc(x.action)}</code></td><td>${esc(x.entityId)}</td><td class="a108-sm"><code>${esc(JSON.stringify(x.details).slice(0, 220))}</code></td></tr>`)) + pager("audit", list.length) : empty("No audit entries")}`;
  }
  function vSystem() {
    const a = actor(), h = E.health(), cfg = loadCfg();
    const lim = [
      ["Government 108 network", "Not connected. Requests entered here are not sent to any real 108 control room."],
      ["Live GPS / vehicle tracking", "Not connected. Tracking runs in a clearly labelled simulation mode unless a tracking API is configured below."],
      ["Maps and road routing / ETA", "Not connected. A schematic position plot is shown; no ETA is calculated."],
      ["Hospital capacity / emergency-department status", "Not connected. Shown only when a named person records a verified status."],
      ["Staff authentication", "Simulated. The role selector stands in for real sign-in. Permissions are still enforced on every operation."],
      ["Data storage", storageOk ? "This browser only (localStorage key \"" + KEY + "\"). Not secure, not shared between devices, not backed up. This is not production healthcare infrastructure." : "Memory only (browser storage blocked)."]
    ];
    return `<div class="a108-h"><h2>System status &amp; limitations</h2><span class="a108-muted a108-sm">Module v${esc(C.VERSION)}</span></div>
      <div class="a108-card"><h3>What is and is not connected</h3><dl class="a108-dl">${lim.map(l => `<dt>${esc(l[0])}</dt><dd>${esc(l[1])}</dd>`).join("")}</dl><p class="a108-sm">See <code>documentation/PRODUCTION_REQUIREMENTS.md</code> for the services needed for live use.</p></div>
      <div class="a108-card"><h3>Storage</h3><p class="a108-sm">Adapter: ${esc(h.adapter)} · Size: ${h.bytes ? (h.bytes / 1024).toFixed(0) + " KB" : "—"}${h.lastError ? " · Last error: " + esc(h.lastError) : ""}</p>
        ${can("data.admin") ? `<div class="a108-row">${btn("Export all module data (JSON)", "exportAll", "", "sm")}${btn("Load training dataset", "training", "", "sm")}${btn("Reset all module data…", "reset", "", "sm warn")}</div><p class="a108-sm a108-muted">The training dataset adds 6 ambulances and 12 staff marked TRAINING DATA (Pune district)${CFG.hospitalRegistry ? ", plus hospitals from the portal's facility registry" : ""}. It adds no emergency requests, so no performance figures are invented.</p>` : `<p class="a108-sm a108-muted">Only a Super Administrator can export, load training data or reset.</p>`}</div>
      ${can("data.admin") ? `<div class="a108-card"><h3>Tracking provider</h3><form class="a108-form" data-form="trackcfg"><label class="a108-fl grow"><span>Tracking API URL (HTTPS). Leave blank for simulation mode.</span><input name="trackingUrl" value="${esc(cfg.trackingUrl || "")}" placeholder="https://avl.example.gov.in/api/positions"></label>${btn("Save", "saveTrackCfg", "data-submit", "sm pri")}</form><p class="a108-sm a108-muted">Expected response: <code>{"positions":[{"ambulanceId":"AMB-0001","lat":18.52,"lon":73.85,"at":1734760000000}]}</code>. Invalid entries are rejected and nothing is invented when the service fails.</p></div>` : ""}
      <div class="a108-card"><h3>Role permissions</h3>${table(["Permission"].concat(C.ROLES.filter(r => r[0] !== "public").map(r => r[1])), Object.keys(C.PERMS).map(p => `<tr><td><code>${esc(p)}</code></td>${C.ROLES.filter(r => r[0] !== "public").map(r => `<td>${C.PERMS[p].includes(r[0]) ? "✓" : ""}</td>`).join("")}</tr>`), "a108-sm")}</div>`;
  }
  const VIEWS = { help: vPublic, dash: vDash, mine: vMine, incoming: vIncoming, requests: vRequests, dispatch: vDispatch, track: vTrack, fleet: vFleet, staff: vStaff, hospitals: vHospitals, history: vHistory, reports: vReports, audit: vAudit, system: vSystem };

  /* ---------------------------- modals ---------------------------- */
  function openModal(m) { U.opener = U.opener || document.activeElement; U.modal = m; renderModal(); }
  function closeModal() { U.modal = null; const el = document.querySelector("#amb108-root .a108-mwrap"); if (el) el.remove(); const o = U.opener; U.opener = null; if (o && document.body.contains(o)) try { o.focus(); } catch (e) {} }
  function renderModal() {
    const r = root(); let w = r.querySelector(".a108-mwrap"); const keep = w ? formValues(w) : null;
    if (!w) { w = document.createElement("div"); w.className = "a108-mwrap"; r.querySelector(".a108-shell").appendChild(w); }
    const m = U.modal; let body;
    try { body = m.html(); } catch (e) { body = `<div class="a108-alert crit" role="alert">${esc(e.message)}</div>`; }
    w.innerHTML = `<div class="a108-modal ${m.wide ? "wide" : ""}" role="dialog" aria-modal="true" aria-labelledby="a108-mt"><div class="a108-mh"><h2 id="a108-mt">${esc(m.title)}</h2><button type="button" class="a108-x" data-act="mclose" aria-label="Close dialog">✕</button></div><div class="a108-mb">${body}</div></div>`;
    if (keep && m.keep) restoreValues(w, keep);
    if (!m.rendered) { m.rendered = 1; const f = w.querySelector("input:not([type=hidden]):not([disabled]),select:not([disabled]),textarea,button.pri"); if (f) setTimeout(() => f.focus(), 0); }
  }
  /* Radio groups are keyed by name → checked value. Never write a radio's .value (DEF-002). */
  function formValues(scope) { const o = {}; scope.querySelectorAll("[name]").forEach(el => { if (el.type === "radio") { if (el.checked) o[el.name] = el.value; else if (!(el.name in o)) o[el.name] = null; } else o[el.name] = el.type === "checkbox" ? el.checked : el.value; }); return o; }
  function restoreValues(scope, v) { scope.querySelectorAll("[name]").forEach(el => { if (!(el.name in v)) return; if (el.type === "radio") el.checked = !el.disabled && v[el.name] === el.value; else if (el.type === "checkbox") el.checked = v[el.name]; else el.value = v[el.name]; }); }
  function readForm(scope) {
    const out = {};
    scope.querySelectorAll("[name]").forEach(el => {
      if (el.type === "radio" && !el.checked) return;
      const v = el.type === "checkbox" ? el.checked : el.value, path = el.name.split(".");
      let o = out; for (let i = 0; i < path.length - 1; i++) o = o[path[i]] || (o[path[i]] = {});
      o[path[path.length - 1]] = v;
    });
    return out;
  }
  function field(label, name, val, o) {
    o = o || {}; const id = "a108-f-" + name.replace(/\W/g, "_"), req = o.req ? ' aria-required="true"' : "", hint = o.hint ? `<small id="${id}-h">${esc(o.hint)}</small>` : "";
    let inp;
    if (o.select) inp = `<select id="${id}" name="${esc(name)}"${req}${o.dis ? " disabled" : ""}>${opts(o.select, val, o.blank)}</select>`;
    else if (o.area) inp = `<textarea id="${id}" name="${esc(name)}" rows="${o.rows || 3}" maxlength="${o.max || 1000}"${req}>${esc(val == null ? "" : val)}</textarea>`;
    else if (o.check) return `<label class="a108-chk"><input type="checkbox" id="${id}" name="${esc(name)}" ${val ? "checked" : ""}> ${esc(label)}</label>`;
    else inp = `<input id="${id}" name="${esc(name)}" type="${o.type || "text"}" value="${esc(val == null ? "" : val)}"${o.max ? ` maxlength="${o.max}"` : ""}${o.ph ? ` placeholder="${esc(o.ph)}"` : ""}${o.mode ? ` inputmode="${o.mode}"` : ""}${o.minv != null ? ` min="${o.minv}"` : ""}${o.maxv != null ? ` max="${o.maxv}"` : ""}${o.step ? ` step="${o.step}"` : ""}${req}${hint ? ` aria-describedby="${id}-h"` : ""}>`;
    return `<label class="a108-fl ${o.cls || ""}" for="${id}"><span>${esc(label)}${o.req ? ' <i aria-hidden="true">*</i>' : ""}</span>${inp}${hint}</label>`;
  }
  function showErrors(e) {
    const w = document.querySelector("#amb108-root .a108-mwrap");
    if (!w) return toast(e.message, "err");
    w.querySelectorAll(".a108-ferr").forEach(x => x.remove()); w.querySelectorAll("[aria-invalid]").forEach(x => x.removeAttribute("aria-invalid"));
    const box = w.querySelector(".a108-errbox") || w.querySelector(".a108-mb").insertAdjacentElement("afterbegin", Object.assign(document.createElement("div"), { className: "a108-errbox" }));
    box.setAttribute("role", "alert");
    if (e.code === "VALIDATION" && e.fields) {
      const keys = Object.keys(e.fields);
      box.innerHTML = `<b>Please correct ${keys.length} field${keys.length > 1 ? "s" : ""}:</b><ul>${keys.map(k => `<li>${esc(e.fields[k])}</li>`).join("")}</ul>`;
      let first = null;
      keys.forEach(k => { const nm = k === "pickup.gps" ? "pickup.lat" : k; const el = w.querySelector(`[name="${nm}"]`); if (el) { el.setAttribute("aria-invalid", "true"); const s = document.createElement("small"); s.className = "a108-ferr"; s.textContent = e.fields[k]; el.insertAdjacentElement("afterend", s); first = first || el; } });
      if (first) first.focus();
    } else box.innerHTML = `<b>${e.code === "FORBIDDEN" ? "Not permitted" : e.code === "CONFLICT" ? "Changed by someone else" : e.code === "STORAGE" ? "Could not save" : "Not possible"}:</b> ${esc(e.message)}`;
  }
  /* run a mutation: lock (cross-tab when supported) → engine → feedback */
  function run(fn, ok, after) {
    if (U.busy) return Promise.resolve(); U.busy = true;
    const btns = document.querySelectorAll("#amb108-root button"); btns.forEach(b => { if (!b.disabled) { b.dataset.a108b = 1; b.disabled = true; } });
    const exec = () => { try { const res = fn(); if (ok) toast(typeof ok === "function" ? ok(res) : ok); if (after) after(res); else { closeModal(); render(); } return res; } catch (e) { if (e && e.code === "DUPLICATE" && U.onDup) { U.onDup(e); } else if (e && e.name === "AmbError") { if (U.modal) showErrors(e); else toast(e.message, "err"); } else { console.error(e); toast("Unexpected error: " + (e && e.message), "err"); } return null; } };
    const fin = () => { U.busy = false; document.querySelectorAll("#amb108-root button[data-a108b]").forEach(b => { b.disabled = false; delete b.dataset.a108b; }); };
    const p = navigator.locks && navigator.locks.request ? navigator.locks.request("amb108-db", () => exec()) : Promise.resolve().then(exec);
    return p.then(r => { fin(); return r; }, e => { fin(); toast("Unexpected error: " + e.message, "err"); });
  }
  function confirmBox(title, msg, o) {
    o = o || {};
    openModal({ title, html: () => `<form class="a108-form"><p>${msg}</p>${o.reason ? field(o.reasonLabel || "Reason", "reason", "", { area: true, req: true, max: 300, rows: 2 }) : ""}${o.extra ? o.extra() : ""}${o.typed ? field('Type "' + o.typed + '" to confirm', "typed", "", { req: true }) : ""}<div class="a108-mf">${btn("Back", "mclose", "", "ghost")}${btn(esc(o.okLabel || "Confirm"), "mok", "data-submit", o.danger ? "danger" : "pri")}</div></form>`, onOk: o.onOk });
  }

  /* request form */
  function reqForm(id) {
    const a = actor(), r = id ? E.getRequest(a, id) : null, p = r ? r.pickup : { state: "Maharashtra" }, hs = E.listHospitals(a);
    const tok = token();
    U.onDup = e => { const w = document.querySelector("#amb108-root .a108-mwrap"); const box = w && (w.querySelector(".a108-errbox") || w.querySelector(".a108-mb").insertAdjacentElement("afterbegin", Object.assign(document.createElement("div"), { className: "a108-errbox" }))); if (box) { box.setAttribute("role", "alert"); box.innerHTML = `<b>Possible duplicate.</b> A similar request was registered in the last ${E.settings().dupWindowMin} minutes: ${e.matches.map(m => `<button type="button" class="a108-link" data-act="viewReq" data-id="${esc(m)}">${esc(m)}</button>`).join(", ")}. If this is a separate emergency (another patient, a second caller about a different incident), save it anyway.<div class="a108-row">${btn("Save as separate emergency", "saveReqDup", "", "danger sm")}</div>`; box.scrollIntoView({ block: "nearest" }); } };
    openModal({
      title: r ? "Edit request " + r.id : "New emergency request", wide: true, keep: true, tok,
      html: () => `<form class="a108-form" data-form="req" novalidate>
        <div class="a108-alert crit-soft a108-sm"><b>Life-threatening?</b> Make sure the caller is connected to <a href="tel:108">108</a>. Do not delay real help to fill in this form.</div>
        <fieldset><legend>Emergency</legend><div class="a108-fg">
          ${field("Emergency category", "category", r ? r.category : "", { select: C.CATEGORIES, blank: "Choose…", req: true })}
          ${field("Priority", "priority", r ? r.priority : "", { select: C.PRIORITIES.map(x => [x[0], x[1]]), blank: "Choose…", req: true, hint: "Critical: life-threatening now (not breathing, unconscious, major bleeding, stroke/heart signs)." })}
          ${field("Number of patients", "patients", r ? r.patients : 1, { type: "number", minv: 1, maxv: 50, req: true })}
          ${r ? "" : field("Request source", "source", "108 call", { select: C.SOURCES })}
        </div></fieldset>
        <fieldset><legend>Patient &amp; caller</legend><div class="a108-fg">
          ${field("Patient name (if known)", "patientName", r ? r.patientName : "", { max: 100 })}
          ${field("Age (if known)", "patientAge", r && r.patientAge != null ? r.patientAge : "", { type: "number", minv: 0, maxv: 120, mode: "numeric" })}
          ${field("Contact number", "contact", r ? r.contact : "", { type: "tel", req: true, ph: "10-digit mobile", mode: "tel" })}
        </div></fieldset>
        <fieldset><legend>Pickup location</legend><div class="a108-fg">
          ${field("Pickup address", "pickup.address", p.address, { req: true, max: 300, cls: "span2" })}
          ${field("Landmark", "pickup.landmark", p.landmark, { max: 150 })}
          ${field("City / village", "pickup.city", p.city, { max: 80 })}
          ${field("District", "pickup.district", p.district, { req: true, max: 80 })}
          ${field("State", "pickup.state", p.state, { select: C.STATES, blank: "Choose…", req: true })}
          ${field("PIN code", "pickup.pin", p.pin, { mode: "numeric", max: 6 })}
          ${field("Caller consents to sharing GPS location", "pickup.gpsConsent", p.gpsConsent, { check: true })}
          ${field("Latitude", "pickup.lat", p.lat, { mode: "decimal", ph: "e.g. 18.5204" })}
          ${field("Longitude", "pickup.lon", p.lon, { mode: "decimal", ph: "e.g. 73.8567" })}
          <div class="a108-fl">${btn("📍 Use this device's location", "geoFill", "", "sm ghost")}<small>Only with the caller's consent, and only when the device is at the pickup location.</small></div>
        </div></fieldset>
        <fieldset><legend>Destination &amp; notes</legend><div class="a108-fg">
          ${r ? "" : field("Destination hospital (if known)", "destHospitalId", "", { select: hs.map(h => [h.id, h.name + " — " + h.district]), blank: "Not decided" })}
          ${field("Additional emergency information", "info", r ? r.info : "", { area: true, max: 1000, cls: "span2" })}
        </div></fieldset>
        <div class="a108-mf">${btn("Cancel", "mclose", "", "ghost")}${btn(r ? "Save changes" : "Register request", "saveReq", `data-submit data-id="${esc(id || "")}"`, "pri")}</div></form>`
    });
  }
  function saveReq(id, dup) {
    const w = document.querySelector("#amb108-root .a108-mwrap form"), d = readForm(w);
    const tok = U.modal && U.modal.tok;
    if (id) { const r0 = E.getRequest(actor(), id); const patch = {}; ["patientName", "patientAge", "contact", "category", "priority", "patients", "info"].forEach(k => { if (String(d[k] == null ? "" : d[k]) !== String(r0[k] == null ? "" : r0[k])) patch[k] = d[k]; }); if (JSON.stringify(d.pickup) !== JSON.stringify(r0.pickup)) patch.pickup = d.pickup; return run(() => E.updateRequest(actor(), id, patch), "Request updated.", () => { closeModal(); render(); }); }
    return run(() => E.createRequest(actor(), d, { clientToken: tok, confirmDuplicate: !!dup }), res => res.replayed ? "Already saved as " + res.request.id + "." : "Request " + res.request.id + " registered.", res => { closeModal(); U.tab = can("dispatch.assign") ? "dispatch" : U.tab; render(); });
  }
  /* dispatch / reassign */
  function assignForm(id, re) {
    const a = actor(), r = E.getRequest(a, id), ambs = E.eligibleAmbulances(a), drv = E.eligibleStaff(a, "DRIVER"), emt = E.eligibleStaff(a, "EMT");
    const cur = re && r.dispatch ? r.dispatch : null;
    const crit = ["CARDIAC", "BREATHING", "STROKE", "UNCONSCIOUS"].includes(r.category) && r.priority === "CRITICAL";
    U.dispSel = U.dispSel && U.dispSel.req === id ? U.dispSel : { req: id, amb: "" };
    openModal({
      title: (re ? "Reassign " : "Assign ambulance — ") + r.id, wide: true, keep: true,
      html: () => {
        const selAmb = ambs.find(x => x.id === U.dispSel.amb);
        return `<form class="a108-form" data-form="assign">
        <div class="a108-card a108-sm">${prioPill(r.priority)} <b>${esc(catL(r.category))}</b> · ${esc([r.pickup.address, r.pickup.landmark, r.pickup.city, r.pickup.district].filter(Boolean).join(", "))} · ${esc(r.patients)} patient(s)${cur ? `<div>Current: <b>${esc(cur.regNo)}</b> · ${esc(cur.driverName)}${cur.emtName ? " / " + esc(cur.emtName) : ""}</div>` : ""}</div>
        ${crit ? `<div class="a108-alert warn a108-sm">Critical ${esc(catL(r.category).toLowerCase())}: an Advanced Life Support (ALS) ambulance is recommended when one is available.</div>` : ""}
        <p class="a108-sm a108-muted">Choose the ambulance yourself. Distance and arrival time are not calculated, because no verified GPS or road-routing service is connected. Ambulances and staff that cannot be dispatched are listed with the reason.</p>
        <fieldset><legend>Ambulance</legend><div class="a108-pick" role="radiogroup">${ambs.map(x => `<label class="a108-opt ${x.ok ? "" : "dis"}"><input type="radio" name="ambulanceId" value="${esc(x.id)}" ${x.ok ? "" : "disabled"} ${U.dispSel.amb === x.id ? "checked" : ""}> <b>${esc(x.regNo)}</b> · ${esc(x.type)} · ${esc(x.base)}, ${esc(x.district)} ${x.ok ? ambPill(x.status) : `<span class="a108-sm a108-why">Not available: ${esc(x.reasons.join(", "))}</span>`}${x.serviceOverdue ? " " + pill("Service overdue", "warn") : ""}</label>`).join("") || empty("No ambulances registered")}</div></fieldset>
        <div class="a108-fg">
          ${field("Driver", "driverId", selAmb && drv.find(s => s.id === selAmb.homeDriverId && s.ok) ? selAmb.homeDriverId : "", { select: drv.map(s => [s.id, s.name + (s.ok ? "" : " — unavailable: " + s.reasons.join(", "))]), blank: "Choose driver…", req: true })}
          ${field("EMT", "emtId", selAmb && emt.find(s => s.id === selAmb.homeEmtId && s.ok) ? selAmb.homeEmtId : "", { select: emt.map(s => [s.id, s.name + (s.ok ? "" : " — unavailable: " + s.reasons.join(", "))]), blank: "Choose EMT…", hint: "Required except for Patient Transport Vehicles." })}
          ${field("Dispatch time (leave blank for now)", "at", "", { type: "datetime-local" })}
          ${re ? field("What happens to the current ambulance?", "previousAmbulanceStatus", "RETURNING", { select: [["RETURNING", "Returning to base"], ["AVAILABLE", "Available now"], ["MAINTENANCE", "Maintenance"], ["OUT_OF_SERVICE", "Out of service"]] }) : ""}
          ${re ? field("Reason for reassignment", "reason", "", { area: true, req: true, max: 300, rows: 2, cls: "span2" }) : ""}
        </div>
        <div class="a108-mf">${btn("Cancel", "mclose", "", "ghost")}${btn(re ? "Confirm reassignment" : "Confirm dispatch", "doAssign", `data-submit data-id="${esc(id)}" data-re="${re ? 1 : ""}"`, "pri")}</div></form>`;
      }
    });
    // disable unavailable staff options
    setTimeout(() => { document.querySelectorAll('#amb108-root [name=driverId] option, #amb108-root [name=emtId] option').forEach(o => { if (o.textContent.indexOf("unavailable") >= 0) o.disabled = true; }); }, 0);
  }
  const toTime = v => (v ? Date.parse(v) : null);

  function viewReq(id) {
    const a = actor();
    openModal({
      title: "Request " + id, wide: true,
      html: () => {
        const r = E.getRequest(a, id), d = r.dispatch, term = C.TERMINAL_REQ.includes(r.status);
        const acts = [];
        if (!term && can("request.edit")) acts.push(btn("Edit details", "editReq", `data-id="${esc(id)}"`, "sm"));
        if (r.status === "PENDING" && can("dispatch.assign")) acts.push(btn("Assign ambulance", "assign", `data-id="${esc(id)}"`, "pri sm"));
        acts.push(stageButtons(r));
        if (["DISPATCHED", "EN_ROUTE", "AT_SCENE", "PATIENT_ONBOARD", "TRANSPORTING"].includes(r.status) && can("dispatch.reassign")) acts.push(btn("Reassign", "reassign", `data-id="${esc(id)}"`, "sm"));
        if (["DISPATCHED", "EN_ROUTE"].includes(r.status) && can("dispatch.cancel")) acts.push(btn("Withdraw dispatch", "undispatch", `data-id="${esc(id)}"`, "sm"));
        if (!term && r.status !== "AT_HOSPITAL" && can("dest.change")) acts.push(btn(r.destHospitalId ? "Change destination" : "Set destination", "dest", `data-id="${esc(id)}"`, "sm"));
        if (r.destHospitalId && r.status !== "CANCELLED" && can("hospital.confirm")) acts.push(btn("Receiving confirmation", "hconfirm", `data-id="${esc(id)}"`, "sm"));
        if (["PATIENT_ONBOARD", "TRANSPORTING", "AT_HOSPITAL", "COMPLETED"].includes(r.status) && can("trip.handover") && (a.role !== "emt" || (d && d.emtId === a.staffId))) acts.push(btn("Clinical handover", "handover", `data-id="${esc(id)}"`, "sm"));
        if (!term && can("request.escalate")) acts.push(btn("Escalate", "escalate", `data-id="${esc(id)}"`, "sm warn"));
        if (r.status === "PENDING" && r.possibleDuplicateOf && r.possibleDuplicateOf.length && can("request.cancel")) acts.push(btn("Merge as duplicate", "dupOf", `data-id="${esc(id)}" data-of="${esc(r.possibleDuplicateOf[0])}"`, "sm"));
        if (["PENDING", "DISPATCHED", "EN_ROUTE", "AT_SCENE"].includes(r.status) && can("request.cancel")) acts.push(btn("Cancel request", "cancelReq", `data-id="${esc(id)}"`, "sm danger"));
        return `${r.masked ? `<div class="a108-alert info a108-sm">Patient name, phone and exact location are masked for your role.</div>` : ""}
          <div class="a108-row">${prioPill(r.priority)} ${reqPill(r.status)} ${r.transfer ? pill("Patient transferred between ambulances", "info") : ""} ${r.needsReassignment && !term ? pill("Needs reassignment", "warn") : ""}</div>
          <div class="a108-row a108-acts">${acts.join("")}</div>
          <div class="a108-grid2"><dl class="a108-dl">
            <dt>Category</dt><dd>${esc(catL(r.category))}</dd><dt>Patient</dt><dd>${esc(r.patientName || "(unknown)")}${r.patientAge != null ? ", age " + esc(r.patientAge) : ""}</dd><dt>Patients</dt><dd>${esc(r.patients)}</dd>
            <dt>Contact</dt><dd>${r.masked ? esc(r.contact) : `<a href="tel:${esc(r.contact)}">${esc(r.contact)}</a>`}</dd><dt>Source</dt><dd>${esc(r.source)}${r.externalRef ? " · ref " + esc(r.externalRef) : ""}</dd>
            <dt>Pickup</dt><dd>${esc(r.pickup.address)}${r.pickup.landmark ? "<br>Landmark: " + esc(r.pickup.landmark) : ""}<br>${esc([r.pickup.city, r.pickup.district, r.pickup.state, r.pickup.pin].filter(Boolean).join(", "))}</dd>
            <dt>GPS</dt><dd>${r.pickup.lat != null ? esc(r.pickup.lat + ", " + r.pickup.lon) + " (caller consented)" : "Not provided"}</dd>
            <dt>Destination</dt><dd>${esc(hospName(r.destHospitalId) || "Not set")}${r.hospitalConfirm ? "<br>" + pill(r.hospitalConfirm.decision, r.hospitalConfirm.decision === "ACCEPTED" ? "ok" : "crit-soft") + " " + esc(r.hospitalConfirm.by + " · " + dt(r.hospitalConfirm.at) + (r.hospitalConfirm.note ? " · " + r.hospitalConfirm.note : "")) : ""}</dd>
            <dt>Information</dt><dd class="a108-pre">${esc(r.info || "—")}</dd>
            ${r.cancel ? `<dt>Cancelled</dt><dd>${esc(r.cancel.reason)} — ${esc(r.cancel.by)}, ${esc(dt(r.cancel.at))}</dd>` : ""}${r.outcome ? `<dt>Outcome</dt><dd>${esc(r.outcome)}</dd>` : ""}
            ${r.handover ? `<dt>Clinical handover</dt><dd class="a108-pre">${esc(r.handover.note)}${r.handover.receivedBy ? "\nReceived by: " + esc(r.handover.receivedBy) : ""}\n— ${esc(r.handover.by)}, ${esc(dt(r.handover.at))}</dd>` : ""}
          </dl><div><h3>Timeline</h3><ol class="a108-tl">${r.timeline.map(t => `<li><b>${esc(dts(t.at))}</b> ${reqPill(t.status)}<div class="a108-sm">${esc(t.note)}</div><div class="a108-sm a108-muted">${esc(t.by)} (${esc(C.roleLabel(t.role))})</div></li>`).join("")}</ol>
          <h3>Response times</h3><dl class="a108-dl"><dt>Registered → dispatched</dt><dd>${esc(mins(r.times.createdAt, r.times.firstDispatchedAt))}</dd><dt>Registered → at scene</dt><dd>${esc(mins(r.times.createdAt, r.times.firstAtSceneAt))}</dd><dt>Pickup → hospital</dt><dd>${esc(mins(r.times.pickupAt, r.times.hospitalAt))}</dd></dl></div></div>
          <h3>Assignment history</h3>${r.dispatchHistory.length ? table(["Dispatch", "Ambulance", "Driver", "EMT", "Dispatched", "Ended", "Result"], r.dispatchHistory.map(x => `<tr><td>${esc(x.id)}</td><td>${esc(x.regNo)}</td><td>${esc(x.driverName)}</td><td>${esc(x.emtName || "—")}</td><td>${esc(dt(x.times.dispatchedAt))}</td><td>${esc(dt(x.endedAt))}</td><td>${pill(x.status, x.status === "ACTIVE" ? "info" : x.status === "COMPLETED" ? "ok" : "mute")}${x.endReason ? `<div class="a108-sm">${esc(x.endReason)}</div>` : ""}</td></tr>`)) : empty("Not dispatched yet")}`;
      }
    });
  }

  /* ---------------------------- events ---------------------------- */
  const H = {
    close: () => close(), mclose: () => closeModal(),
    tab: el => { U.tab = el.dataset.v; closeModal(); render(); const m = document.getElementById("a108-main"); if (m) { m.scrollTop = 0; } },
    page: el => { U.pg[el.dataset.k] = Math.max(0, (U.pg[el.dataset.k] || 0) + +el.dataset.d); render(); },
    clearF: el => { U.f[el.dataset.k] = {}; U.pg[el.dataset.k] = 0; render(); },
    subStaff: el => { U.subStaff = el.dataset.v; render(); },
    repPeriod: el => { U.repPeriod = el.dataset.v; render(); },
    ackRecovered: () => { E.ack(); render(); },
    citizenHelp: () => { try { CFG.citizenHelp(); } catch (e) { toast("The citizen help page is not available.", "err"); } },
    newReq: () => reqForm(null), editReq: el => reqForm(el.dataset.id),
    saveReq: el => saveReq(el.dataset.id, false), saveReqDup: () => saveReq(null, true),
    viewReq: el => { closeModal(); viewReq(el.dataset.id); },
    geoFill: () => { const w = document.querySelector("#amb108-root .a108-mwrap"); const c = w.querySelector('[name="pickup.gpsConsent"]'); if (!c.checked) return toast("Tick the consent box first.", "err"); toast("Finding location…"); PV.deviceLocation().then(r => { if (!r.ok) return toast(r.error, "err"); w.querySelector('[name="pickup.lat"]').value = r.lat.toFixed(6); w.querySelector('[name="pickup.lon"]').value = r.lon.toFixed(6); toast("Location filled (accuracy about " + Math.round(r.accuracy || 0) + " m)."); }); },
    assign: el => { closeModal(); U.dispSel = null; assignForm(el.dataset.id, false); },
    reassign: el => { closeModal(); U.dispSel = null; assignForm(el.dataset.id, true); },
    doAssign: el => {
      const w = document.querySelector("#amb108-root .a108-mwrap form"), d = readForm(w), sel = w.querySelector("[name=ambulanceId]:checked");
      const payload = { ambulanceId: sel ? sel.value : "", driverId: d.driverId, emtId: d.emtId, at: toTime(d.at), reason: d.reason, previousAmbulanceStatus: d.previousAmbulanceStatus };
      const re = !!el.dataset.re, id = el.dataset.id;
      if (re) confirmBox("Confirm reassignment", "The current ambulance will be released and the new crew dispatched. The previous assignment stays in the history.", { okLabel: "Reassign", onOk: () => run(() => E.reassign(actor(), id, payload), "Reassigned.") });
      else run(() => E.dispatch(actor(), id, payload), r => "Dispatched " + (r.dispatch ? r.dispatch.regNo : "") + ".");
    },
    stage: el => {
      const id = el.dataset.id, s = el.dataset.s;
      openModal({ title: C.STAGES[s].label, html: () => `<form class="a108-form"><p>Record <b>${esc(C.STAGES[s].label.toLowerCase())}</b> for ${esc(id)}.</p>${field("Time (leave blank for now)", "at", "", { type: "datetime-local", hint: "Must not be earlier than the previous step or in the future." })}${field("Note (optional)", "note", "", { max: 300 })}<div class="a108-mf">${btn("Back", "mclose", "", "ghost")}${btn("Record", "doStage", `data-submit data-id="${esc(id)}" data-s="${s}"`, "pri")}</div></form>` });
    },
    doStage: el => { const d = readForm(document.querySelector("#amb108-root .a108-mwrap form")); run(() => E.advanceTrip(actor(), el.dataset.id, el.dataset.s, { at: toTime(d.at), note: d.note }), "Recorded: " + C.STAGES[el.dataset.s].label + "."); },
    complete: el => {
      const id = el.dataset.id, r = E.getRequest(actor(), id), atScene = r.status === "AT_SCENE";
      openModal({ title: "Complete " + id, html: () => `<form class="a108-form"><p>${atScene ? "Close this request at the pickup location (no hospital transport)." : "Confirm the patient was handed over at the hospital."} The ambulance will be marked <b>Returning</b>; mark it available when it is back in service.</p>${atScene ? field("Outcome", "outcome", "", { select: C.SCENE_OUTCOMES, blank: "Choose…", req: true }) : ""}${field("Time (leave blank for now)", "at", "", { type: "datetime-local" })}${field("Note (optional)", "note", "", { max: 300 })}<div class="a108-mf">${btn("Back", "mclose", "", "ghost")}${btn("Complete request", "doComplete", `data-submit data-id="${esc(id)}"`, "pri")}</div></form>` });
    },
    doComplete: el => { const d = readForm(document.querySelector("#amb108-root .a108-mwrap form")); run(() => E.completeRequest(actor(), el.dataset.id, { outcome: d.outcome, at: toTime(d.at), note: d.note }), "Request completed."); },
    undispatch: el => { const id = el.dataset.id; confirmBox("Withdraw dispatch", "The ambulance will be released and " + esc(id) + " returns to the dispatch queue.", { reason: true, okLabel: "Withdraw dispatch", danger: true, onOk: d => run(() => E.cancelDispatch(actor(), id, d.reason), "Dispatch withdrawn.") }); },
    cancelReq: el => { const id = el.dataset.id; confirmBox("Cancel request " + id, "Cancelling releases any assigned ambulance. This cannot be undone.", { reason: true, reasonLabel: "Cancellation reason", okLabel: "Cancel request", danger: true, onOk: d => run(() => E.cancelRequest(actor(), id, d.reason), "Request cancelled.") }); },
    escalate: el => { const id = el.dataset.id; confirmBox("Escalate " + id, "Priority goes up one level. A critical request escalated again alerts the supervisor.", { reason: true, okLabel: "Escalate", onOk: d => run(() => E.escalateRequest(actor(), id, d.reason), r => "Priority now " + priL(r.priority) + ".") }); },
    dupOf: el => { const id = el.dataset.id, of = el.dataset.of; confirmBox("Merge " + id + " as duplicate", "Mark " + esc(id) + " as a duplicate of " + esc(of) + ". It will be closed as cancelled with that reason.", { okLabel: "Merge", onOk: () => run(() => E.markDuplicate(actor(), id, of), "Merged as duplicate.") }); },
    dest: el => {
      const id = el.dataset.id, r = E.getRequest(actor(), id), hs = E.listHospitals(actor());
      openModal({ title: "Destination hospital — " + id, html: () => `<form class="a108-form">${hs.length ? field("Hospital", "hospitalId", r.destHospitalId, { select: hs.map(h => [h.id, h.name + " — " + h.district + (h.edStatus === "VERIFIED_OPEN" ? " (ED open, verified)" : h.edStatus === "VERIFIED_CLOSED" ? " (ED CLOSED, verified)" : "")]), blank: "Choose…", req: true }) + (r.destHospitalId ? field("Reason for change", "reason", "", { area: true, req: true, rows: 2, max: 300 }) : "") : empty("No hospitals recorded", "Add hospitals under Hospitals.")}<p class="a108-sm a108-muted">Changing the destination clears any earlier receiving confirmation.</p><div class="a108-mf">${btn("Back", "mclose", "", "ghost")}${hs.length ? btn("Save destination", "doDest", `data-submit data-id="${esc(id)}"`, "pri") : ""}</div></form>` });
    },
    doDest: el => { const d = readForm(document.querySelector("#amb108-root .a108-mwrap form")); if (!d.hospitalId) return showErrors({ code: "VALIDATION", fields: { hospitalId: "Choose a hospital." }, message: "" }); run(() => E.changeDestination(actor(), el.dataset.id, d.hospitalId, d.reason), "Destination saved."); },
    hconfirm: el => {
      const id = el.dataset.id;
      openModal({ title: "Receiving hospital confirmation — " + id, html: () => `<form class="a108-form">${field("Decision", "decision", "ACCEPTED", { select: [["ACCEPTED", "Accepted: emergency department will receive"], ["DECLINED", "Declined: cannot receive"]] })}${field("Confirmed by (name / designation)", "confirmedBy", actor().role === "hospital" ? "" : "", { req: true, max: 100 })}${field("Note (required when declining)", "note", "", { area: true, rows: 2, max: 300 })}<div class="a108-mf">${btn("Back", "mclose", "", "ghost")}${btn("Save", "doHconfirm", `data-submit data-id="${esc(id)}"`, "pri")}</div></form>` });
    },
    doHconfirm: el => { const d = readForm(document.querySelector("#amb108-root .a108-mwrap form")); run(() => E.hospitalConfirm(actor(), el.dataset.id, d), "Confirmation recorded."); },
    handover: el => {
      const id = el.dataset.id, r = E.getRequest(actor(), id);
      openModal({ title: "Clinical handover — " + id, html: () => `<form class="a108-form">${field("Handover summary (condition, vitals, treatment given)", "note", r.handover ? r.handover.note : "", { area: true, req: true, rows: 5, max: 1000 })}${field("Received by (hospital staff name)", "receivedBy", r.handover ? r.handover.receivedBy : "", { max: 100 })}<div class="a108-mf">${btn("Back", "mclose", "", "ghost")}${btn("Save handover", "doHandover", `data-submit data-id="${esc(id)}"`, "pri")}</div></form>` });
    },
    doHandover: el => { const d = readForm(document.querySelector("#amb108-root .a108-mwrap form")); run(() => E.recordHandover(actor(), el.dataset.id, d), "Handover saved."); },
    release: el => { const id = el.dataset.id; run(() => E.releaseAmbulance(actor(), id), "Ambulance marked available."); },
    breakdown: el => {
      const id = el.dataset.id, a = E.lookup("ambulances", id);
      confirmBox("Report breakdown — " + a.regNo, "The ambulance is taken off the road. If it is on an emergency, the request is flagged for reassignment straight away.", { reason: true, reasonLabel: "What happened?", okLabel: "Report breakdown", danger: true, extra: () => field("Mark as out of service (not just maintenance)", "oos", false, { check: true }), onOk: d => run(() => E.reportBreakdown(actor(), id, d.reason, { outOfService: d.oos }), r => r.affectedRequest ? "Breakdown recorded. " + r.affectedRequest + " needs a new ambulance." : "Breakdown recorded.") });
    },
    ambStatus: el => {
      const id = el.dataset.id, s = el.dataset.s, a = E.lookup("ambulances", id);
      if (s === "AVAILABLE") return confirmBox("Return " + a.regNo + " to service", "Confirm the vehicle is roadworthy, equipped and its documents are valid.", { okLabel: "Return to service", onOk: () => run(() => E.setAmbulanceStatus(actor(), id, s, ""), "Back in service.") });
      confirmBox((s === "MAINTENANCE" ? "Send to maintenance — " : "Mark out of service — ") + a.regNo, "The ambulance cannot be dispatched until it is returned to service.", { reason: true, okLabel: "Confirm", onOk: d => run(() => E.setAmbulanceStatus(actor(), id, s, d.reason), "Status updated.") });
    },
    archiveAmb: el => { const id = el.dataset.id, a = E.lookup("ambulances", id); confirmBox("Archive " + a.regNo, "The ambulance is hidden from active lists. Its trip history and audit records are kept.", { reason: true, okLabel: "Archive", danger: true, onOk: d => run(() => E.archiveAmbulance(actor(), id, d.reason), "Archived.") }); },
    archiveStaff: el => { const id = el.dataset.id; confirmBox("Archive staff record " + id, "The person is removed from rosters. Their trip history is kept.", { reason: true, okLabel: "Archive", danger: true, onOk: d => run(() => E.archiveStaff(actor(), id, d.reason), "Archived.") }); },
    archiveHosp: el => { const id = el.dataset.id; confirmBox("Archive hospital " + id, "The hospital is hidden from destination lists. Past requests keep their records.", { okLabel: "Archive", danger: true, onOk: () => run(() => E.archiveHospital(actor(), id), "Archived.") }); },
    ambForm: el => {
      const id = el.dataset.id, x = id ? E.lookup("ambulances", id) : { state: "Maharashtra", equipment: {} }, st = E.listStaff(actor());
      openModal({ title: id ? "Edit ambulance " + x.regNo : "Add ambulance", wide: true, keep: true, html: () => `<form class="a108-form" novalidate><div class="a108-fg">
        ${field("Vehicle registration number", "regNo", x.regNo, { req: true, ph: "MH 12 AB 1234" })}${field("Ambulance type", "type", x.type, { select: C.AMB_TYPES, blank: "Choose…", req: true })}${field("Vehicle category", "category", x.category, { select: C.VEHICLE_CATEGORIES, blank: "Choose…", req: true })}${field("Vehicle model", "model", x.model, { req: true, max: 80 })}
        ${field("Assigned location (base)", "base", x.base, { req: true, max: 120 })}${field("District", "district", x.district, { req: true, max: 80 })}${field("State", "state", x.state, { select: C.STATES, blank: "Choose…", req: true })}
        ${field("Home driver", "homeDriverId", x.homeDriverId, { select: st.filter(s => s.kind === "DRIVER").map(s => [s.id, s.name]), blank: "None" })}${field("Home EMT", "homeEmtId", x.homeEmtId, { select: st.filter(s => s.kind === "EMT").map(s => [s.id, s.name]), blank: "None" })}
        ${field("Last service date", "lastService", x.lastService, { type: "date" })}${field("Next service due", "nextServiceDue", x.nextServiceDue, { type: "date" })}${field("Insurance valid until", "insuranceValidUntil", x.insuranceValidUntil, { type: "date", req: true })}${field("Fitness certificate valid until", "fitnessValidUntil", x.fitnessValidUntil, { type: "date", req: true })}${field("Registration valid until", "registrationValidUntil", x.registrationValidUntil, { type: "date", req: true })}
        </div><fieldset><legend>Equipment on board</legend><div class="a108-fg">${C.EQUIPMENT.map(e => field(e[1], "equipment." + e[0], x.equipment && x.equipment[e[0]], { check: true })).join("")}</div></fieldset>
        <div class="a108-mf">${btn("Cancel", "mclose", "", "ghost")}${btn("Save ambulance", "saveAmb", `data-submit data-id="${esc(id || "")}"`, "pri")}</div></form>` });
    },
    saveAmb: el => { const d = readForm(document.querySelector("#amb108-root .a108-mwrap form")), id = el.dataset.id; run(() => id ? E.updateAmbulance(actor(), id, d) : E.addAmbulance(actor(), d), a => (id ? "Saved " : "Added ") + a.regNo + "."); },
    staffForm: el => {
      const id = el.dataset.id, x = id ? E.listStaff(actor(), { includeArchived: true }).find(s => s.id === id) : { kind: el.dataset.kind, duty: "ON_DUTY" }, k = x.kind, ambs = E.listAmbulances(actor());
      openModal({ title: (id ? "Edit " : "Add ") + (k === "DRIVER" ? "driver" : "EMT"), keep: true, html: () => `<form class="a108-form" novalidate><input type="hidden" name="kind" value="${esc(k)}"><div class="a108-fg">
        ${field("Full name", "name", x.name, { req: true, max: 100 })}${field("Contact number", "phone", x.phone, { type: "tel", req: true })}
        ${k === "DRIVER" ? field("Driving licence number", "licenceNo", x.licenceNo, { req: true, ph: "MH1220110012345" }) + field("Licence expiry", "licenceExpiry", x.licenceExpiry, { type: "date", req: true }) : field("Qualification", "qualification", x.qualification, { req: true, max: 120 }) + field("Certification valid until", "certValidUntil", x.certValidUntil, { type: "date", req: true })}
        ${field("Home ambulance", "assignedAmbulanceId", x.assignedAmbulanceId, { select: ambs.map(a => [a.id, a.regNo]), blank: "None" })}${field("Duty status", "duty", x.duty, { select: Object.keys(C.DUTY).map(d => [d, C.DUTY[d]]) })}
        </div><div class="a108-mf">${btn("Cancel", "mclose", "", "ghost")}${btn("Save", "saveStaff", `data-submit data-id="${esc(id || "")}"`, "pri")}</div></form>` });
    },
    saveStaff: el => { const d = readForm(document.querySelector("#amb108-root .a108-mwrap form")), id = el.dataset.id; run(() => id ? E.updateStaff(actor(), id, d) : E.addStaff(actor(), d), s => (id ? "Saved " : "Added ") + s.name + "."); },
    hospForm: el => {
      const id = el.dataset.id, x = id ? E.lookup("hospitals", id) : { state: "Maharashtra", edStatus: "UNKNOWN" };
      openModal({ title: id ? "Edit hospital" : "Add hospital", wide: true, keep: true, html: () => `<form class="a108-form" novalidate><div class="a108-fg">
        ${field("Hospital name", "name", x.name, { req: true, max: 150, cls: "span2" })}${field("Address", "address", x.address, { req: true, max: 300, cls: "span2" })}${field("District", "district", x.district, { req: true, max: 80 })}${field("State", "state", x.state, { select: C.STATES, blank: "Choose…", req: true })}
        ${field("Emergency contact number", "phone", x.phone, { type: "tel" })}${field("Registry reference (e.g. HFR ID)", "regRef", x.regRef, { max: 120 })}
        ${field("Latitude", "lat", x.lat, { mode: "decimal" })}${field("Longitude", "lon", x.lon, { mode: "decimal" })}
        ${field("Emergency department status", "edStatus", x.edStatus, { select: [["UNKNOWN", "Not verified"], ["VERIFIED_OPEN", "Open — verified"], ["VERIFIED_CLOSED", "Closed — verified"]] })}${field("Verified by (required if verified)", "verifiedBy", x.verifiedBy, { max: 100 })}
        ${field("Relevant services (e.g. trauma, cath lab, NICU)", "services", x.services, { max: 300, cls: "span2" })}${field("Services verified by phone / site visit", "servicesVerified", x.servicesVerified, { check: true })}
        </div><div class="a108-mf">${btn("Cancel", "mclose", "", "ghost")}${btn("Save hospital", "saveHosp", `data-submit data-id="${esc(id || "")}"`, "pri")}</div></form>` });
    },
    saveHosp: el => { const d = readForm(document.querySelector("#amb108-root .a108-mwrap form")), id = el.dataset.id; run(() => id ? E.updateHospital(actor(), id, d) : E.addHospital(actor(), d), h => (id ? "Saved " : "Added ") + h.name + "."); },
    importHosp: () => {
      let list = []; try { list = CFG.hospitalRegistry() || []; } catch (e) {}
      if (!list.length) return toast("The portal's facility registry is not available on this page.", "err");
      const ds = Array.from(new Set(list.map(h => h.district))).sort();
      openModal({ title: "Import hospitals from the portal facility registry", html: () => `<form class="a108-form"><p class="a108-sm">${list.length.toLocaleString("en-IN")} government hospitals, medical colleges and CHCs are in the portal's registry. Names, addresses and coordinates come from the registry. Emergency-department status is imported as <b>Not verified</b>.</p>${field("District", "district", "", { select: ds, blank: "Choose…", req: true })}<div class="a108-mf">${btn("Back", "mclose", "", "ghost")}${btn("Import", "doImport", "data-submit", "pri")}</div></form>` });
      U.importList = list;
    },
    doImport: () => { const d = readForm(document.querySelector("#amb108-root .a108-mwrap form")); if (!d.district) return showErrors({ code: "VALIDATION", fields: { district: "Choose a district." } }); const sel = U.importList.filter(h => h.district === d.district); run(() => E.importHospitals(actor(), sel), r => r.added + " hospitals imported" + (r.skipped ? ", " + r.skipped + " skipped (already present or incomplete)" : "") + "."); },
    histCSV: () => download("ambulance108_history_" + C.ymd(Date.now()) + ".csv", C.toCSV(E.history(actor(), U.f.hist || {}), HIST_COLS)),
    histPrint: () => { const l = E.history(actor(), U.f.hist || {}); printHTML("Emergency request history", `<table>${"<tr>" + HIST_COLS.map(c => `<th>${esc(c[1])}</th>`).join("") + "</tr>"}${l.map(r => "<tr>" + HIST_COLS.map(c => `<td>${esc(typeof c[0] === "function" ? c[0](r) : r[c[0]])}</td>`).join("") + "</tr>").join("")}</table>`); },
    repCSV: el => {
      const R = E.reports(actor(), U.f.rep || {}), k = el.dataset.r, d = C.ymd(Date.now());
      const map = {
        period: [R[U.repPeriod], [["key", "Period"], ["total", "Total"], ["completed", "Completed"], ["cancelled", "Cancelled"]]],
        category: [R.category, [["label", "Category"], ["total", "Requests"]]],
        district: [R.district, [["district", "District"], ["total", "Total"], ["completed", "Completed"], ["cancelled", "Cancelled"], ["avgResponseMin", "Avg response (min)"]]],
        utilisation: [R.utilisation, [["regNo", "Ambulance"], ["type", "Type"], ["status", "Status"], ["trips", "Trips"], ["completed", "Completed"], ["busyMin", "Busy minutes"], ["utilisationPct", "Utilisation %"]]],
        cancelled: [R.cancelled, [["id", "Request"], [r => dts(r.at), "Cancelled at"], ["district", "District"], ["category", "Category"], ["reason", "Reason"]]],
        maintenance: [R.maintenance, [["id", "Record"], ["regNo", "Ambulance"], ["type", "Type"], [r => dts(r.openedAt), "Opened"], [r => dts(r.closedAt), "Closed"], ["reason", "Reason"], ["by", "By"]]],
        staff: [R.staff, [["id", "Staff ID"], ["name", "Name"], ["kind", "Role"], ["duty", "Duty"], ["trips", "Trips"], ["completed", "Completed"], [r => dts(r.lastTrip), "Last trip"], ["docValidUntil", "Licence / cert. valid until"]]]
      }[k];
      download("ambulance108_" + k + "_" + d + ".csv", C.toCSV(map[0], map[1]));
    },
    repPrint: () => { const m = document.getElementById("a108-main").cloneNode(true); m.querySelectorAll("button,.a108-filters,details summary").forEach(b => b.remove()); m.querySelectorAll("details").forEach(x => x.setAttribute("open", "")); printHTML("Ambulance (108) — reports & analytics", m.innerHTML); },
    auditCSV: () => download("ambulance108_audit_" + C.ymd(Date.now()) + ".csv", C.toCSV(E.auditLog(actor(), U.f.audit || {}), [[r => dts(r.at), "Time"], ["by", "User"], ["role", "Role"], ["action", "Action"], ["entity", "Entity"], ["entityId", "Record"], [r => JSON.stringify(r.details), "Details"]])),
    exportAll: () => download("ambulance108_data_" + C.ymd(Date.now()) + ".json", E.exportAll(actor()), "application/json"),
    training: () => confirmBox("Load training dataset", "Adds 6 ambulances and 12 staff, all marked TRAINING DATA" + (CFG.hospitalRegistry ? ", plus Pune district hospitals from the portal's facility registry" : "") + ". No emergency requests are created.", { okLabel: "Load", onOk: () => { let hs = []; try { hs = CFG.hospitalRegistry ? CFG.hospitalRegistry().filter(h => h.district === "Pune").slice(0, 25) : []; } catch (e) {} run(() => E.loadTrainingData(actor(), hs), "Training dataset loaded."); } }),
    reset: () => confirmBox("Reset all module data", "Deletes every request, ambulance, staff and hospital record in this browser. The last 1,000 audit entries are kept. Export first if you need a copy.", { typed: "RESET", okLabel: "Reset everything", danger: true, onOk: d => run(() => E.resetAll(actor(), d.typed), "Module data reset.") }),
    saveTrackCfg: () => { const d = readForm(document.querySelector('#amb108-root [data-form="trackcfg"]')), u = (d.trackingUrl || "").trim(); if (u && !/^https:\/\/[^\s]+$/i.test(u)) return toast("The tracking API URL must start with https://", "err"); const c = loadCfg(); c.trackingUrl = u; saveCfg(c); if (u && U.sim.on) stopSim(); toast(u ? "Tracking API saved." : "Simulation mode restored."); render(); },
    trackPick: el => { U.trackSel = U.trackSel === el.dataset.id ? "" : el.dataset.id; render(); },
    trackRefresh: () => {
      const cfg = loadCfg();
      if (!cfg.trackingUrl) { const n = can("location.update") ? simStep() : 0; U.trackMsg = ""; toast(n ? "Simulated positions advanced for " + n + " ambulance(s)." : "No simulated movement: no active trip has a pickup or hospital position."); return render(); }
      toast("Contacting tracking API…");
      PV.HttpTrackingProvider({ url: cfg.trackingUrl }).refresh().then(res => {
        if (!res.ok) { U.trackMsg = res.error + " Last known positions are shown unchanged; nothing has been invented."; return render(); }
        let n = 0; res.positions.forEach(p => { try { E.updateLocation(actor(), p.ambulanceId, p); n++; } catch (e) {} });
        U.trackMsg = res.rejected ? res.rejected + " invalid position(s) were rejected." : ""; toast(n + " position(s) updated from the tracking API."); render();
      });
    },
    simToggle: () => { if (U.sim.on) stopSim(); else { U.sim.on = true; U.sim.timer = setInterval(() => { if (!isOpen()) return stopSim(); simStep(); if (U.tab === "track" && !U.modal) render(); }, 3000); toast("Simulation running. Positions are NOT real."); } render(); },
    devLoc: el => { const id = el.dataset.id; toast("Requesting device location…"); PV.deviceLocation().then(r => { if (!r.ok) return toast(r.error, "err"); run(() => E.updateLocation(actor(), id, { lat: r.lat, lon: r.lon, source: "DEVICE" }), "Device location shared."); }); },
    mok: () => { const m = U.modal, w = document.querySelector("#amb108-root .a108-mwrap form"), d = w ? readForm(w) : {}; if (m && m.onOk) m.onOk(d); }
  };
  function stopSim() { U.sim.on = false; clearInterval(U.sim.timer); U.sim.timer = null; }
  function onClick(e) {
    const el = e.target.closest("[data-act]"); if (!el || el.tagName === "SELECT" || el.disabled) return;
    const a = el.getAttribute("data-act"); if (!H[a]) return;
    e.preventDefault();
    if (U.modal && el.closest(".a108-mwrap") == null && a !== "close") U.opener = el;
    try { H[a](el, e); } catch (err) { console.error(err); toast(err && err.name === "AmbError" ? err.message : "Unexpected error: " + (err && err.message), "err"); }
  }
  function onChange(e) {
    const t = e.target;
    if (t.matches("[data-act=role]")) {
      const [role, id] = t.value.split(":"), lbl = C.roleLabel(role);
      if (role === "driver" || role === "emt") { const s = E.lookup("staff", id); U.actor = { role, staffId: id, name: (s ? s.name : id) + " (" + lbl + ")" }; }
      else if (role === "hospital") { const h = E.lookup("hospitals", id); U.actor = { role, hospitalId: id, name: "Coordinator, " + (h ? h.name : id) }; }
      else U.actor = { role, name: lbl };
      stopSim(); U.pg = {}; closeModal(); render(); toast("Now working as " + U.actor.name + " (simulated sign-in)."); return;
    }
    if (t.matches("[data-act=trackSel]")) { U.trackSel = t.value; return render(); }
    if (t.matches("[data-act=duty]")) { const id = t.dataset.id; run(() => E.setDuty(actor(), id, t.value), "Duty status updated."); return; }
    if (t.matches("[name=ambulanceId]") && U.dispSel) { U.dispSel.amb = t.value; renderModal(); setTimeout(() => { document.querySelectorAll('#amb108-root [name=driverId] option, #amb108-root [name=emtId] option').forEach(o => { if (o.textContent.indexOf("unavailable") >= 0) o.disabled = true; }); const a = E.eligibleAmbulances(actor()).find(x => x.id === t.value), w = document.querySelector("#amb108-root .a108-mwrap"); if (a && w) { const dr = E.eligibleStaff(actor(), "DRIVER").find(s => s.id === a.homeDriverId && s.ok), em = E.eligibleStaff(actor(), "EMT").find(s => s.id === a.homeEmtId && s.ok); if (dr) w.querySelector("[name=driverId]").value = dr.id; if (em) w.querySelector("[name=emtId]").value = em.id; } }, 0); return; }
    if (t.dataset.filter && (t.tagName === "SELECT" || t.type === "checkbox" || t.type === "date")) setFilter(t);
  }
  function setFilter(t) { const k = t.dataset.filter, f = U.f[k] || (U.f[k] = {}); f[t.dataset.fk] = t.type === "checkbox" ? t.checked : t.value; U.pg[k] = 0; if (k === "hist") U.pg.hist = 0; if (k === "req") U.pg.req = 0; render(); }
  let inT = null;
  function onInput(e) { const t = e.target; if (t.dataset.filter && t.tagName === "INPUT" && t.type !== "checkbox" && t.type !== "date") { clearTimeout(inT); inT = setTimeout(() => setFilter(t), 250); } }
  function onKey(e) {
    if (e.key === "Escape") { e.stopPropagation(); if (U.modal) closeModal(); else close(); return; }
    if (e.key === "Tab" && U.modal) { const m = document.querySelector("#amb108-root .a108-modal"); if (!m) return; const f = [...m.querySelectorAll("a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea")].filter(x => x.offsetParent !== null); if (!f.length) return; const first = f[0], last = f[f.length - 1]; if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); } }
  }

  /* ---------------------------- open / close ---------------------- */
  const isOpen = () => { const r = document.getElementById("amb108-root"); return !!(r && r.classList.contains("on")); };
  let prevOverflow = "";
  function open(tab) {
    const r = root(); actor();
    importExternal();
    if (tab) U.tab = tab;
    if (!r.classList.contains("on")) { U.lastFocus = document.activeElement; prevOverflow = document.documentElement.style.overflow; }
    r.classList.add("on"); document.documentElement.style.overflow = "hidden"; render();
    setTimeout(() => { const m = document.getElementById("a108-main"); if (m) m.focus({ preventScroll: true }); }, 0);
  }
  function close() {
    const r = document.getElementById("amb108-root"); if (!r) return;
    stopSim(); closeModal(); r.classList.remove("on"); document.documentElement.style.overflow = prevOverflow;
    if (U.lastFocus && document.body.contains(U.lastFocus)) try { U.lastFocus.focus(); } catch (e) {}
  }
  /* citizen requests from the portal's own SOS page (read-only import, idempotent by externalRef) */
  function importExternal() {
    if (!CFG.externalRequests) return;
    let list = []; try { list = CFG.externalRequests() || []; } catch (e) { return; }
    const sys = { role: "dispatcher", name: "Portal citizen SOS import" };
    let n = 0, bad = 0; list.forEach(x => { try { const res = E.createRequest(sys, x, { confirmDuplicate: true }); if (!res.replayed) n++; } catch (e) { bad++; } });
    U.importSkipped = bad;
    if (n || bad) setTimeout(() => toast((n ? n + " new request(s) imported from the portal's citizen SOS page. " : "") + (bad ? bad + " citizen request(s) could not be imported (for example, no valid phone number): check the citizen SOS control room." : ""), bad ? "err" : ""), 300);
  }
  window.addEventListener("storage", e => { if (e.key === KEY) { E.notifyExternalChange(); if (isOpen() && !U.modal) render(); } });

  window.AMB108 = { open, close, isOpen, engine: E, version: C.VERSION, setActor: a => { U.actor = a; if (isOpen()) render(); }, _state: U };
})();
