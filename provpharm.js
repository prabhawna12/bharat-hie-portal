/* ============================================================================
   Pharmacy provider dashboards (Pharmacist · Doctor · District officer).
   Modelled on the Bharat HIE Pharmacy Management Module (backend/pharmacy):
   - order workflow SENT → ACCEPTED → READY → DELIVERED (+ REJECTED / CANCELLED)
   - stock check on accept, FEFO dispensing (expired batches never used),
     Schedule H1 needs an authorised pharmacist, uploaded Rx must be verified
   - inventory (batches, expiry, low stock, write-off), medicine master,
     purchase orders, GST invoices (MRP is GST-inclusive), PM-JAY claim prep,
     sales and H1 register reports
   - doctor e-prescriptions go straight into the chosen pharmacy's queue
   - district officer sees only their district
   All pharmacy accounts on this device share one store (bh-pc-pharmacy)
   until the backend is connected. No dosing instructions are stored.
   ========================================================================== */
(function () {
  "use strict";
  if (!window.BHPROV) return;
  var U = window.BHPROV.u, esc = U.esc, DAY = U.DAY;
  var KEY = "bh-pc-pharmacy";

  var MEDS = [
    ["Paracetamol 500 mg tablet", "OTC", 5, 2.1, 1, 300], ["Amoxicillin 500 mg capsule", "H", 5, 6.5, 1, 200], ["Metformin 500 mg tablet", "H", 5, 1.8, 1, 300],
    ["Amlodipine 5 mg tablet", "H", 5, 2.4, 1, 200], ["Atorvastatin 10 mg tablet", "H", 5, 4.2, 0, 150], ["Pantoprazole 40 mg tablet", "H", 5, 3.5, 1, 150],
    ["Azithromycin 500 mg tablet", "H1", 5, 22, 0, 60], ["Cefixime 200 mg tablet", "H1", 5, 11, 0, 60], ["ORS sachet", "OTC", 5, 21, 1, 100],
    ["Iron + folic acid tablet", "OTC", 5, 0.9, 1, 400], ["Insulin (human) 40 IU/ml vial", "H", 5, 165, 0, 20], ["Salbutamol inhaler", "H", 5, 145, 0, 20]
  ].map(function (m, i) { return { id: "M" + (101 + i), n: m[0], sch: m[1], gst: m[2], mrp: m[3], ja: !!m[4], ro: m[5] }; });
  var PNAMES = ["City Care Pharmacy", "Jan Aushadhi Kendra", "Sanjeevani Medicals", "Arogya Medical Stores", "Shree Ganesh Chemists", "Lifeline Pharmacy"];

  function load() { var d = U.get(KEY, null); if (!d) d = { meds: MEDS, ph: {}, orders: [], inv: [], pos: [], tx: [], n: 1000, h1: {} }; return d; }
  function save(d) { U.put(KEY, d); }
  function pkey(name, dist) { return (String(name).trim() + "|" + String(dist || "").trim()).toLowerCase(); }
  function today0() { return U.today0(); }
  function med(d, id) { return d.meds.filter(function (m) { return m.id === id; })[0] || { n: id, sch: "OTC", gst: 5, mrp: 0, ro: 0 }; }
  function usable(b) { return !b.off && b.qty > 0 && b.exp > today0(); }
  function stockOf(p, mid) { return p.b.filter(function (b) { return b.m === mid && usable(b); }).reduce(function (a, b) { return a + b.qty; }, 0); }

  function seedPharmacy(d, name, dist, rr) {
    var k = pkey(name, dist); if (d.ph[k]) return d.ph[k];
    var r = rr || U.rng(U.seedOf(k)), b = [];
    d.meds.forEach(function (m, mi) {
      var n = U.int(r, 1, 3), low = mi % 5 === 3;   // a few medicines start below reorder level
      for (var i = 0; i < n; i++) b.push({ id: "B" + U.int(r, 10000, 99999), m: m.id, no: "B" + U.int(r, 1000, 9999) + String.fromCharCode(65 + i), exp: today0() + (i === 0 ? U.int(r, 40, 200) : U.int(r, 200, 700)) * DAY, qty: low ? U.int(r, 0, Math.floor(m.ro * 0.25)) : U.int(r, Math.floor(m.ro * 0.6), Math.floor(m.ro * 1.2)), off: false });
      if (r() < 0.25) b.push({ id: "B" + U.int(r, 10000, 99999), m: m.id, no: "EX" + U.int(r, 100, 999), exp: today0() - U.int(r, 3, 60) * DAY, qty: U.int(r, 5, 40), off: false });
    });
    var p = { k: k, name: name, dist: dist, b: b };
    d.ph[k] = p;
    var sts = ["SENT", "SENT", "SENT", "ACCEPTED", "ACCEPTED", "READY", "DELIVERED", "DELIVERED", "DELIVERED", "REJECTED"];
    sts.forEach(function (st, i) {
      var t = Date.now() - U.int(r, 1, 160) * 36e5, items = [], used = {};
      var cnt = U.int(r, 1, 3);
      for (var j = 0; j < cnt; j++) { var m = U.pick(r, d.meds); if (used[m.id]) continue; used[m.id] = 1; items.push({ m: m.id, q: Math.max(1, Math.min(U.pick(r, [5, 10, 10, 14, 15, 20, 30]), Math.floor(m.ro / 2))) }); }
      var up = r() < 0.3;
      var o = { id: "ORD-" + (++d.n), ph: k, who: U.person(r), mob: U.mob(r), src: up ? "UPLOAD" : "E-RX", ver: up ? (st === "SENT" ? "PENDING" : "VERIFIED") : "VERIFIED", doc: up ? "" : "Dr. " + U.person(r), docHpr: up ? null : i !== 1, items: items, st: st, t: t, hist: [{ s: "SENT", t: t, by: up ? "Citizen (uploaded Rx)" : "Doctor (e-prescription)" }], disp: [], consent: true };
      if (st !== "SENT") o.hist.push({ s: "ACCEPTED", t: t + 18e5, by: "Pharmacist" });
      if (st === "READY" || st === "DELIVERED") o.hist.push({ s: "READY", t: t + 54e5, by: "Pharmacist" });
      if (st === "DELIVERED") { o.hist.push({ s: "DELIVERED", t: t + 9e6, by: "Pharmacist" }); makeInvoice(d, o, U.pick(r, ["Cash", "UPI", "UPI", "PM-JAY", "Free scheme"]), t + 9e6); }
      if (st === "REJECTED") { o.hist = [o.hist[0], { s: "REJECTED", t: t + 36e5, by: "Pharmacist", reason: "Medicine not in stock" }]; }
      d.orders.push(o);
    });
    return p;
  }
  function ensureDistrict(d, dist) {
    var have = Object.keys(d.ph).filter(function (k) { return d.ph[k].dist.toLowerCase() === String(dist).toLowerCase(); }).length;
    for (var i = 0; have < 4 && i < PNAMES.length; i++) { var k = pkey(PNAMES[i], dist); if (!d.ph[k]) { seedPharmacy(d, PNAMES[i], dist); have++; } }
  }
  function makeInvoice(d, o, mode, at) {
    var lines = o.items.map(function (it) { var m = med(d, it.m), amt = Math.round(m.mrp * it.q * 100) / 100, tax = Math.round((amt - amt / (1 + m.gst / 100)) * 100) / 100; return { n: m.n, q: it.q, mrp: m.mrp, gst: m.gst, amt: amt, taxable: Math.round((amt - tax) * 100) / 100, tax: tax }; });
    var total = lines.reduce(function (a, l) { return a + l.amt; }, 0);
    var inv = { no: "INV-" + (d.inv.length + 5001), ord: o.id, ph: o.ph, who: o.who, lines: lines, total: Math.round(total * 100) / 100, payable: mode === "Free scheme" ? 0 : Math.round(total * 100) / 100, mode: mode, at: at || Date.now(), claim: mode === "PM-JAY" ? "PREPARED" : "" };
    d.inv.push(inv); o.inv = inv.no; return inv;
  }
  function tx(d, p, type, m, batch, q, ref) { d.tx.unshift({ t: Date.now(), ph: p.k, type: type, m: m, b: batch, q: q, ref: ref || "" }); if (d.tx.length > 500) d.tx.length = 500; }

  var ROLES = [
    { k: "pharmacist", label: "Pharmacist", id: "Pharmacy licence / State Pharmacy Council reg. no.", ic: "💊", org: "Pharmacy name", ph: "e.g. MH-PCI-204417" },
    { k: "doctor", label: "Doctor", id: "HPR ID", ic: "🩺", org: "Clinic / hospital name", ph: "e.g. 71-2204-3310-0091" },
    { k: "officer", label: "District officer", id: "Employee ID", ic: "🏛️", org: "Office (e.g. District Health Office)", ph: "e.g. EMP-20431" }
  ];

  window.BHPROV.register("pharmacy", {
    roles: ROLES,
    build: function (C, u) {
      var s = C.sess, d = load(), dist = s.district || "Pune";
      ensureDistrict(d, dist);
      var me = null;
      if (s.role === "pharmacist") { me = seedPharmacy(d, s.org || "My Pharmacy", dist); }
      save(d);
      var stepsOf = ["SENT", "ACCEPTED", "READY", "DELIVERED"];
      function pill(x) { return u.pill(x); }
      function rerender() { window.BHPROV.refresh(); }
      function ord(id) { return d.orders.filter(function (o) { return o.id === id; })[0]; }
      function phOf(o) { return d.ph[o.ph] || { name: "—", dist: "" }; }
      function itemsTxt(o) { return o.items.map(function (i) { return med(d, i.m).n + " × " + i.q; }).join(", "); }
      function stepper(st) {
        if (st === "REJECTED" || st === "CANCELLED") return '<div class="pc-steps"><span class="x">' + st + "</span></div>";
        var i = stepsOf.indexOf(st); return '<div class="pc-steps">' + stepsOf.map(function (x, k) { return '<span class="' + (k <= i ? "is-on" : "") + '">' + x + "</span>"; }).join("") + "</div>";
      }
      var isH1Auth = function () { return !!d.h1[String(s.id).toUpperCase()]; };
      var regNote = '<div class="pc-warn">Your registration is pending verification. Until the registry is connected you can use every feature; once it is connected, only verified ' + (s.role === "doctor" ? "doctors can send Schedule H / H1 medicines" : "pharmacists can dispense") + ".</div>";
      var sample = '<div class="pc-note">Sample orders and stock are shown so you can try the full workflow. Real e-prescriptions and orders appear here once the pharmacy server is connected.</div>';

      /* ---------- order detail (all roles) ---------- */
      C.acts.oview = function (b) {
        var o = ord(b.dataset.id); if (!o) return; var p = phOf(o), act = [];
        if (s.role === "pharmacist" && o.ph === me.k) {
          if (o.src === "UPLOAD" && o.ver === "PENDING" && (o.st === "SENT" || o.st === "ACCEPTED")) act.push('<button type="button" class="pc-b p" data-pc="over" data-id="' + o.id + '">Verify uploaded prescription</button>');
          if (o.st === "SENT") act.push('<button type="button" class="pc-b p" data-pc="ost" data-s="ACCEPTED" data-id="' + o.id + '">Accept (checks stock)</button>', '<button type="button" class="pc-b d" data-pc="orej" data-id="' + o.id + '">Reject</button>');
          if (o.st === "ACCEPTED") act.push('<button type="button" class="pc-b p" data-pc="ost" data-s="READY" data-id="' + o.id + '">Dispense (FEFO) → Ready</button>', '<button type="button" class="pc-b d" data-pc="orej" data-id="' + o.id + '">Reject</button>');
          if (o.st === "READY") act.push('<button type="button" class="pc-b p" data-pc="odel" data-id="' + o.id + '">Deliver & bill</button>', '<button type="button" class="pc-b d" data-pc="ocan" data-id="' + o.id + '">Cancel (return stock)</button>');
        }
        if (s.role === "doctor" && (o.st === "SENT" || o.st === "ACCEPTED")) act.push('<button type="button" class="pc-b d" data-pc="ocan" data-id="' + o.id + '">Cancel order</button>');
        var cols = [{ h: "Medicine", v: function (i) { return med(d, i.m).n; } }, { h: "Schedule", html: function (i) { var x = med(d, i.m).sch; return pill(x === "H1" ? "H1 · RESTRICTED" : x); } }, { h: "Quantity", num: true, v: function (i) { return i.q; } }];
        if (s.role === "pharmacist" && me && o.ph === me.k) cols.push({ h: "In stock", num: true, html: function (i) { var a = stockOf(me, i.m); return a >= i.q ? String(a) : pill("SHORT " + a); } });
        u.modal(u.mhead(o.id + " · " + o.who) + stepper(o.st) +
          '<div class="pc-gm"><div><b>Patient:</b> ' + esc(o.who) + "<br><b>Mobile:</b> " + u.maskM(o.mob) + "<br><b>Pharmacy:</b> " + esc(p.name) + ", " + esc(p.dist) + "</div><div><b>Prescription:</b> " + (o.src === "UPLOAD" ? "Uploaded by citizen " + pill(o.ver) : "e-Prescription · " + esc(o.doc) + " " + pill(o.docHpr === true ? "HPR VERIFIED" : o.docHpr === false ? "HPR NOT VERIFIED" : "HPR PENDING")) + "<br><b>Consent:</b> " + (o.consent ? pill("GRANTED") : pill("REVOKED")) + (o.inv ? "<br><b>Invoice:</b> " + o.inv : "") + "</div></div>" +
          (o.src === "E-RX" ? '<div class="pc-note" style="margin-top:12px">Dosage instructions are on the doctor\'s e-prescription given to the patient. Not valid for dispensing outside this portal.</div>' : "") +
          "<h3 style=\"margin:14px 0 8px\">Medicines</h3>" + u.table(cols, o.items) +
          (o.disp.length ? "<h3 style=\"margin:14px 0 8px\">Dispensed batches (earliest expiry first)</h3>" + u.table([{ h: "Medicine", v: function (x) { return med(d, x.m).n; } }, { h: "Batch", v: function (x) { return x.no; } }, { h: "Expiry", v: function (x) { return u.fd(x.exp); } }, { h: "Qty", num: true, v: function (x) { return x.q + (x.ret ? " (returned)" : ""); } }], o.disp) : "") +
          "<h3 style=\"margin:14px 0 8px\">History</h3><ul class=\"pc-tl\">" + o.hist.map(function (h) { return "<li><b>" + esc(h.s) + "</b> <small>" + u.fdt(h.t) + " · " + esc(h.by) + "</small>" + (h.reason ? "<div><small>Reason: " + esc(h.reason) + "</small></div>" : "") + "</li>"; }).join("") + "</ul>" +
          '<div class="pc-acts">' + act.join("") + "</div>");
      };
      function addHist(o, st, reason) { o.st = st; o.hist.push({ s: st, t: Date.now(), by: s.name + " (" + s.roleLabel + ")", reason: reason || "" }); }
      C.acts.over = function (b) { var o = ord(b.dataset.id); o.ver = "VERIFIED"; o.hist.push({ s: "PRESCRIPTION VERIFIED", t: Date.now(), by: s.name }); save(d); u.toast("Prescription verified", "ok"); C.acts.oview(b); rerender(); };
      C.acts.ost = function (b) {
        var o = ord(b.dataset.id), to = b.dataset.s;
        if (o.src === "UPLOAD" && o.ver !== "VERIFIED") return u.toast("Verify the uploaded prescription first.", "err");
        if (!o.consent) return u.toast("Patient consent is missing or revoked.", "err");
        var short = o.items.filter(function (i) { return stockOf(me, i.m) < i.q; });
        if (short.length) return u.toast("Not enough unexpired stock: " + short.map(function (i) { return med(d, i.m).n + " (" + stockOf(me, i.m) + "/" + i.q + ")"; }).join(", "), "err");
        if (to === "READY") {
          var h1 = o.items.filter(function (i) { return med(d, i.m).sch === "H1"; });
          if (h1.length && !isH1Auth()) return u.toast("Schedule H1 medicine: only a pharmacist authorised for H1 can dispense. Add your authorisation in My profile.", "err");
          if (o.src === "E-RX" && o.docHpr === false && o.items.some(function (i) { return /^H/.test(med(d, i.m).sch); })) return u.toast("Schedule H / H1 medicine from a doctor whose HPR is not verified. Ask the doctor to complete HPR verification.", "err");
          o.disp = [];
          o.items.forEach(function (i) {
            var need = i.q, bs = me.b.filter(function (x) { return x.m === i.m && usable(x); }).sort(function (a, c) { return a.exp - c.exp; });
            bs.forEach(function (x) { if (need <= 0) return; var take = Math.min(need, x.qty); x.qty -= take; need -= take; o.disp.push({ m: i.m, bid: x.id, no: x.no, exp: x.exp, q: take }); tx(d, me, "DISPENSE", i.m, x.no, -take, o.id); });
          });
        }
        addHist(o, to); save(d); u.toast(o.id + " → " + to, "ok"); C.acts.oview(b); rerender();
      };
      C.acts.orej = function (b) {
        u.modal(u.mhead("Reject " + b.dataset.id) + '<form data-f="orejf" data-id="' + b.dataset.id + '"><label for="pp-r">Reason (the patient will see this)</label><select id="pp-r" name="r" class="pc-fw"><option>Medicine not in stock</option><option>Prescription not clear</option><option>Prescription expired</option><option>Patient did not confirm</option><option>Other</option></select><label for="pp-r2">Details (optional)</label><input id="pp-r2" name="x" class="pc-fw" maxlength="200"><div class="pc-acts"><button class="pc-b d">Reject order</button><button type="button" class="pc-b" data-pc-close>Back</button></div></form>');
      };
      C.forms.orejf = function (f) { var v = u.formVals(f), o = ord(f.dataset.id); addHist(o, "REJECTED", v.r + (v.x ? ": " + v.x : "")); save(d); u.closeModal(); u.toast(o.id + " rejected", "ok"); rerender(); };
      C.acts.ocan = function (b) {
        var o = ord(b.dataset.id); if (!confirm("Cancel order " + o.id + "?" + (o.st === "READY" ? " Dispensed stock will be returned to the same batches." : ""))) return;
        if (o.st === "READY") { var p = d.ph[o.ph]; o.disp.forEach(function (x) { var bt = p.b.filter(function (y) { return y.id === x.bid; })[0]; if (bt && bt.exp > today0()) { bt.qty += x.q; x.ret = true; tx(d, p, "RETURN", x.m, x.no, x.q, o.id); } }); }
        addHist(o, "CANCELLED", s.role === "doctor" ? "Cancelled by doctor" : "Cancelled after ready"); save(d); u.closeModal(); u.toast(o.id + " cancelled", "ok"); rerender();
      };
      C.acts.odel = function (b) {
        var o = ord(b.dataset.id);
        u.modal(u.mhead("Deliver & bill " + o.id) + '<form data-f="odelf" data-id="' + o.id + '"><label for="pp-m">Payment</label><select id="pp-m" name="m" class="pc-fw"><option>Cash</option><option>UPI</option><option>PM-JAY</option><option>Free scheme</option></select><div class="pc-note" style="margin-top:12px">MRP includes GST. The invoice shows the taxable value and CGST + SGST for each line. PM-JAY bills create a claim to send to NHA.</div><div class="pc-acts"><button class="pc-b p">Mark delivered & create invoice</button><button type="button" class="pc-b" data-pc-close>Back</button></div></form>');
      };
      C.forms.odelf = function (f) { var v = u.formVals(f), o = ord(f.dataset.id); var inv = makeInvoice(d, o, v.m); addHist(o, "DELIVERED"); save(d); u.toast(o.id + " delivered · " + inv.no, "ok"); showInv(inv.no); rerender(); };
      function showInv(no) {
        var inv = d.inv.filter(function (x) { return x.no === no; })[0]; if (!inv) return; var p = d.ph[inv.ph] || { name: "", dist: "" };
        var tax = inv.lines.reduce(function (a, l) { return a + l.tax; }, 0), taxable = inv.lines.reduce(function (a, l) { return a + l.taxable; }, 0);
        u.modal(u.mhead("Invoice " + inv.no) + "<div><b>" + esc(p.name) + "</b>, " + esc(p.dist) + "<br><small>GSTIN: to be verified · Order " + esc(inv.ord) + " · " + u.fdt(inv.at) + "</small><br>Patient: " + esc(inv.who) + "</div><div style=\"margin-top:10px\">" +
          u.table([{ h: "Medicine", v: function (l) { return l.n; } }, { h: "Qty", num: true, v: function (l) { return l.q; } }, { h: "MRP", num: true, v: function (l) { return u.money(l.mrp); } }, { h: "GST %", num: true, v: function (l) { return l.gst; } }, { h: "Taxable", num: true, v: function (l) { return u.money(l.taxable); } }, { h: "CGST", num: true, v: function (l) { return u.money(l.tax / 2); } }, { h: "SGST", num: true, v: function (l) { return u.money(l.tax / 2); } }, { h: "Amount", num: true, v: function (l) { return u.money(l.amt); } }], inv.lines) +
          '</div><div class="pc-gm" style="margin-top:10px"><div>Payment: <b>' + esc(inv.mode) + "</b>" + (inv.claim ? "<br>PM-JAY claim: " + pill(inv.claim) : "") + '</div><div style="text-align:right">Taxable ' + u.money(taxable) + "<br>GST " + u.money(tax) + "<br><b>Total " + u.money(inv.total) + "</b><br>Payable by patient: <b>" + u.money(inv.payable) + '</b></div></div><div class="pc-acts"><button type="button" class="pc-b p" onclick="window.print()">Print</button>' + (inv.claim === "PREPARED" ? '<button type="button" class="pc-b" data-pc="claim" data-no="' + inv.no + '">Submit PM-JAY claim</button>' : "") + "</div>");
      }
      C.acts.inv = function (b) { showInv(b.dataset.no); };
      C.acts.claim = function (b) { var inv = d.inv.filter(function (x) { return x.no === b.dataset.no; })[0]; inv.claim = "SAVED · NHA NOT CONNECTED"; save(d); u.toast("Claim saved. It will be sent to NHA TMS once official access is connected.", "ok"); showInv(inv.no); rerender(); };

      function orderCols(withAct) {
        return [{ h: "Order", v: function (o) { return o.id; } }, { h: "Patient", html: function (o) { return esc(o.who) + '<br><small style="color:#6B7280">' + u.maskM(o.mob) + "</small>"; } }, { h: "Medicines", v: itemsTxt }, { h: "Rx", html: function (o) { return o.src === "UPLOAD" ? "Upload " + pill(o.ver) : "e-Rx"; } }, { h: "Received", v: function (o) { return u.fdt(o.t); } }, { h: "Status", html: function (o) { return pill(o.st); } },
          { h: "", html: function (o) { return '<button type="button" class="pc-b s ' + (withAct && ["SENT", "ACCEPTED", "READY"].indexOf(o.st) >= 0 ? "p" : "") + '" data-pc="oview" data-id="' + o.id + '">' + (withAct && ["SENT", "ACCEPTED", "READY"].indexOf(o.st) >= 0 ? "Open" : "View") + "</button>"; } }];
      }

      var views = {}, nav;
      /* ================= PHARMACIST ================= */
      if (s.role === "pharmacist") {
        var flt = { st: "", q: "" };
        var mine = function () { return d.orders.filter(function (o) { return o.ph === me.k; }).sort(function (a, b) { return b.t - a.t; }); };
        views.home = function () {
          var o = mine(), t0 = today0(), inv = d.inv.filter(function (x) { return x.ph === me.k; });
          var low = d.meds.filter(function (m) { return stockOf(me, m.id) < m.ro; });
          var nearExp = me.b.filter(function (b) { return usable(b) && b.exp - t0 < 90 * DAY; });
          var expired = me.b.filter(function (b) { return !b.off && b.qty > 0 && b.exp <= t0; });
          return (s.verified ? "" : regNote) + sample +
            '<div class="pc-stats">' + u.stat("New orders", o.filter(function (x) { return x.st === "SENT"; }).length, "waiting to accept") + u.stat("To dispense", o.filter(function (x) { return x.st === "ACCEPTED"; }).length) + u.stat("Ready for pickup", o.filter(function (x) { return x.st === "READY"; }).length) + u.stat("Sales today", u.money(inv.filter(function (x) { return x.at >= t0; }).reduce(function (a, x) { return a + x.total; }, 0))) + "</div>" +
            (expired.length ? '<div class="pc-warn"><b>' + expired.length + ' expired batch(es)</b> are still on the shelf. They are never dispensed. <button type="button" class="pc-b s" data-pc="woff">Write off expired stock</button></div>' : "") +
            u.card("Order queue", u.table(orderCols(true), o.filter(function (x) { return ["SENT", "ACCEPTED", "READY"].indexOf(x.st) >= 0; }), "No open orders."), '<button type="button" class="pc-b s" data-pc="nav" data-r="orders">All orders</button>') +
            '<div class="pc-g2">' + u.card("Low stock (below reorder level)", u.table([{ h: "Medicine", v: function (m) { return m.n; } }, { h: "Stock", num: true, v: function (m) { return stockOf(me, m.id); } }, { h: "Reorder at", num: true, v: function (m) { return m.ro; } }], low, "All medicines above reorder level."), '<button type="button" class="pc-b s" data-pc="nav" data-r="po">Purchase orders</button>') +
            u.card("Expiring within 90 days", u.table([{ h: "Medicine", v: function (b) { return med(d, b.m).n; } }, { h: "Batch", v: function (b) { return b.no; } }, { h: "Expiry", v: function (b) { return u.fd(b.exp); } }, { h: "Qty", num: true, v: function (b) { return b.qty; } }], nearExp.sort(function (a, b) { return a.exp - b.exp; }), "Nothing expiring soon.")) + "</div>";
        };
        views.orders = function () {
          var rows = mine().filter(function (o) { return (!flt.st || o.st === flt.st) && (!flt.q || (o.id + " " + o.who + " " + o.mob + " " + itemsTxt(o)).toLowerCase().indexOf(flt.q.toLowerCase()) >= 0); });
          return '<div class="pc-filters"><select data-chg="pfs" aria-label="Status"><option value="">All statuses</option>' + ["SENT", "ACCEPTED", "READY", "DELIVERED", "REJECTED", "CANCELLED"].map(function (x) { return "<option" + (flt.st === x ? " selected" : "") + ">" + x + "</option>"; }).join("") + '</select><input type="search" data-inp="pfq" value="' + esc(flt.q) + '" placeholder="Search patient, order, medicine" aria-label="Search"></div><div id="pp-ol">' + u.table(orderCols(true), rows, "No matching orders.") + "</div>";
        };
        C.on.pfs = function (t) { flt.st = t.value; rerender(); };
        C.on.pfq = function (t) { flt.q = t.value; var x = document.getElementById("pp-ol"); if (x) x.innerHTML = u.table(orderCols(true), mine().filter(function (o) { return (!flt.st || o.st === flt.st) && (!flt.q || (o.id + " " + o.who + " " + o.mob + " " + itemsTxt(o)).toLowerCase().indexOf(flt.q.toLowerCase()) >= 0); }), "No matching orders."); };
        views.inv = function () {
          var t0 = today0();
          var sum = d.meds.map(function (m) { var bs = me.b.filter(function (b) { return b.m === m.id; }); return { m: m, use: stockOf(me, m.id), near: bs.filter(function (b) { return usable(b) && b.exp - t0 < 90 * DAY; }).reduce(function (a, b) { return a + b.qty; }, 0), exp: bs.filter(function (b) { return !b.off && b.exp <= t0; }).reduce(function (a, b) { return a + b.qty; }, 0) }; });
          return u.card("Stock by medicine", u.table([{ h: "Medicine", v: function (r) { return r.m.n; } }, { h: "Schedule", html: function (r) { return pill(r.m.sch); } }, { h: "Usable stock", num: true, v: function (r) { return r.use; } }, { h: "Expiring ≤ 90 days", num: true, v: function (r) { return r.near; } }, { h: "Expired (not usable)", num: true, v: function (r) { return r.exp; } }, { h: "Reorder at", num: true, v: function (r) { return r.m.ro; } }, { h: "Status", html: function (r) { return pill(r.use === 0 ? "STOCK OUT" : r.use < r.m.ro ? "LOW" : "OK"); } }], sum),
            '<button type="button" class="pc-b p s" data-pc="sin">+ Stock in</button><button type="button" class="pc-b s" data-pc="woff">Write off expired</button><button type="button" class="pc-b s" data-pc="stcsv">⬇ CSV</button>') +
            u.card("Batches", u.table([{ h: "Medicine", v: function (b) { return med(d, b.m).n; } }, { h: "Batch", v: function (b) { return b.no; } }, { h: "Expiry", v: function (b) { return u.fd(b.exp); } }, { h: "Qty", num: true, v: function (b) { return b.qty; } }, { h: "Status", html: function (b) { return pill(b.off ? "WRITTEN OFF" : b.exp <= t0 ? "EXPIRED" : b.exp - t0 < 90 * DAY ? "NEAR EXPIRY" : b.qty ? "OK" : "EMPTY"); } }], me.b.slice().sort(function (a, b) { return a.m < b.m ? -1 : a.m > b.m ? 1 : a.exp - b.exp; }))) +
            u.card("Stock movements", u.table([{ h: "When", v: function (x) { return u.fdt(x.t); } }, { h: "Type", html: function (x) { return pill(x.type); } }, { h: "Medicine", v: function (x) { return med(d, x.m).n; } }, { h: "Batch", v: function (x) { return x.b; } }, { h: "Qty", num: true, v: function (x) { return (x.q > 0 ? "+" : "") + x.q; } }, { h: "Ref", v: function (x) { return x.ref; } }], d.tx.filter(function (x) { return x.ph === me.k; }).slice(0, 40), "No stock movements yet."));
        };
        C.acts.stcsv = function () { u.csv("pharmacy-stock", [{ h: "Medicine", v: function (b) { return med(d, b.m).n; } }, { h: "Batch", v: function (b) { return b.no; } }, { h: "Expiry", v: function (b) { return new Date(b.exp).toISOString().slice(0, 10); } }, { h: "Qty", v: function (b) { return b.qty; } }, { h: "Written off", v: function (b) { return b.off ? "Yes" : "No"; } }], me.b); };
        C.acts.woff = function () {
          var ex = me.b.filter(function (b) { return !b.off && b.qty > 0 && b.exp <= today0(); });
          if (!ex.length) return u.toast("No expired stock to write off.", "ok");
          if (!confirm("Write off " + ex.length + " expired batch(es)? They will be removed from stock.")) return;
          ex.forEach(function (b) { tx(d, me, "WRITE-OFF", b.m, b.no, -b.qty, "Expired"); b.off = true; b.qty = 0; }); save(d); u.toast("Expired stock written off", "ok"); rerender();
        };
        C.acts.sin = function () {
          u.modal(u.mhead("Stock in") + '<form data-f="sinf"><label for="pp-s1">Medicine</label><select id="pp-s1" name="m" class="pc-fw">' + d.meds.map(function (m) { return '<option value="' + m.id + '">' + esc(m.n) + "</option>"; }).join("") + '</select><div class="pc-gm"><div><label for="pp-s2">Batch number</label><input id="pp-s2" name="no" class="pc-fw" maxlength="20"></div><div><label for="pp-s3">Expiry date</label><input id="pp-s3" name="exp" type="date" class="pc-fw"></div><div><label for="pp-s4">Quantity</label><input id="pp-s4" name="q" class="pc-fw" inputmode="numeric"></div><div><label for="pp-s5">MRP per unit (₹)</label><input id="pp-s5" name="mrp" class="pc-fw" inputmode="decimal"></div></div><div class="pc-acts"><button class="pc-b p">Add to stock</button><button type="button" class="pc-b" data-pc-close>Cancel</button></div></form>');
        };
        C.forms.sinf = function (f) {
          var v = u.formVals(f), q = parseInt(v.q, 10), exp = v.exp ? new Date(v.exp + "T00:00:00").getTime() : 0, m = med(d, v.m);
          if (!v.no) return u.toast("Enter the batch number.", "err"); if (!exp || exp <= today0()) return u.toast("Expiry date must be in the future.", "err"); if (!(q > 0)) return u.toast("Enter a quantity above zero.", "err");
          if (v.mrp && m.mrp && +v.mrp > m.mrp * 1.2) u.toast("Warning: MRP is more than 20% above the listed price. Check the NPPA ceiling price.", "err");
          me.b.push({ id: "B" + Date.now(), m: v.m, no: v.no.toUpperCase(), exp: exp, qty: q, off: false }); tx(d, me, "STOCK IN", v.m, v.no.toUpperCase(), q, "Manual"); save(d); u.closeModal(); u.toast("Stock added", "ok"); rerender();
        };
        views.meds = function () {
          return u.card("Medicine master", u.table([{ h: "Code", v: function (m) { return m.id; } }, { h: "Medicine", v: function (m) { return m.n; } }, { h: "Schedule", html: function (m) { return pill(m.sch); } }, { h: "GST %", num: true, v: function (m) { return m.gst; } }, { h: "MRP (₹)", num: true, v: function (m) { return m.mrp; } }, { h: "Jan Aushadhi", v: function (m) { return m.ja ? "Yes" : "—"; } }, { h: "Reorder at", num: true, v: function (m) { return m.ro; } }], d.meds), '<button type="button" class="pc-b p s" data-pc="madd">+ Add medicine</button>') +
            '<div class="pc-note">Prices and GST rates here are sample values. Check them against the current NPPA price list and GST notification before billing.</div>';
        };
        C.acts.madd = function () { u.modal(u.mhead("Add medicine") + '<form data-f="maddf"><label for="pp-a1">Medicine name and strength</label><input id="pp-a1" name="n" class="pc-fw" maxlength="80"><div class="pc-gm"><div><label for="pp-a2">Schedule</label><select id="pp-a2" name="sch" class="pc-fw"><option>OTC</option><option>H</option><option>H1</option><option>G</option></select></div><div><label for="pp-a3">GST %</label><select id="pp-a3" name="gst" class="pc-fw"><option>5</option><option>12</option><option>18</option><option>0</option></select></div><div><label for="pp-a4">MRP per unit (₹)</label><input id="pp-a4" name="mrp" class="pc-fw" inputmode="decimal"></div><div><label for="pp-a5">Reorder level</label><input id="pp-a5" name="ro" class="pc-fw" inputmode="numeric"></div></div><label class="pc-chk"><input type="checkbox" name="ja"> Jan Aushadhi (PMBJP) generic</label><div class="pc-acts"><button class="pc-b p">Save</button><button type="button" class="pc-b" data-pc-close>Cancel</button></div></form>'); };
        C.forms.maddf = function (f) { var v = u.formVals(f); if (v.n.length < 3 || !(+v.mrp > 0)) return u.toast("Enter the name and MRP.", "err"); d.meds.push({ id: "M" + (101 + d.meds.length), n: v.n, sch: v.sch, gst: +v.gst, mrp: +v.mrp, ja: !!v.ja, ro: +v.ro || 50 }); save(d); u.closeModal(); u.toast("Medicine added", "ok"); rerender(); };
        views.po = function () {
          var sug = d.meds.filter(function (m) { return stockOf(me, m.id) < m.ro; }).map(function (m) { return { m: m, have: stockOf(me, m.id), q: m.ro * 2 - stockOf(me, m.id) }; });
          var pos = d.pos.filter(function (p) { return p.ph === me.k; });
          return u.card("Reorder suggestions", u.table([{ h: "Medicine", v: function (r) { return r.m.n; } }, { h: "In stock", num: true, v: function (r) { return r.have; } }, { h: "Reorder at", num: true, v: function (r) { return r.m.ro; } }, { h: "Suggested qty", num: true, v: function (r) { return r.q; } }], sug, "No medicine is below its reorder level."), sug.length ? '<button type="button" class="pc-b p s" data-pc="pocr">Create purchase order</button>' : "") +
            u.card("Purchase orders", u.table([{ h: "PO", v: function (p) { return p.no; } }, { h: "Created", v: function (p) { return u.fdt(p.t); } }, { h: "Lines", v: function (p) { return p.lines.map(function (l) { return med(d, l.m).n + " × " + l.q; }).join(", "); } }, { h: "Status", html: function (p) { return pill(p.st); } },
              { h: "", html: function (p) { return p.st === "DRAFT" ? '<button type="button" class="pc-b s p" data-pc="posub" data-no="' + p.no + '">Submit to supplier</button>' : p.st === "SUBMITTED" ? '<button type="button" class="pc-b s p" data-pc="porec" data-no="' + p.no + '">Receive into stock</button>' : ""; } }], pos, "No purchase orders yet."));
        };
        C.acts.pocr = function () { var lines = d.meds.filter(function (m) { return stockOf(me, m.id) < m.ro; }).map(function (m) { return { m: m.id, q: m.ro * 2 - stockOf(me, m.id) }; }); d.pos.unshift({ no: "PO-" + (d.pos.length + 301), ph: me.k, t: Date.now(), lines: lines, st: "DRAFT" }); save(d); u.toast("Purchase order created", "ok"); rerender(); };
        C.acts.posub = function (b) { var p = d.pos.filter(function (x) { return x.no === b.dataset.no; })[0]; p.st = "SUBMITTED"; save(d); u.toast(p.no + " submitted", "ok"); rerender(); };
        C.acts.porec = function (b) {
          var p = d.pos.filter(function (x) { return x.no === b.dataset.no; })[0];
          p.lines.forEach(function (l, i) { var no = p.no + "-" + (i + 1); me.b.push({ id: "B" + Date.now() + i, m: l.m, no: no, exp: today0() + 540 * DAY, qty: l.q, off: false }); tx(d, me, "STOCK IN", l.m, no, l.q, p.no); });
          p.st = "RECEIVED"; save(d); u.toast(p.no + " received into stock", "ok"); rerender();
        };
        views.bill = function () {
          var inv = d.inv.filter(function (x) { return x.ph === me.k; }).sort(function (a, b) { return b.at - a.at; });
          var tot = inv.reduce(function (a, x) { return a + x.total; }, 0), gst = inv.reduce(function (a, x) { return a + x.lines.reduce(function (c, l) { return c + l.tax; }, 0); }, 0);
          return '<div class="pc-stats">' + u.stat("Invoices", inv.length) + u.stat("Billed (incl. GST)", u.money(Math.round(tot))) + u.stat("GST collected", u.money(Math.round(gst))) + u.stat("PM-JAY claims to send", inv.filter(function (x) { return x.claim === "PREPARED"; }).length) + "</div>" +
            u.card("Invoices", u.table([{ h: "Invoice", v: function (x) { return x.no; } }, { h: "Date", v: function (x) { return u.fdt(x.at); } }, { h: "Patient", v: function (x) { return x.who; } }, { h: "Payment", v: function (x) { return x.mode; } }, { h: "Total", num: true, v: function (x) { return u.money(x.total); } }, { h: "Claim", html: function (x) { return x.claim ? pill(x.claim) : "—"; } }, { h: "", html: function (x) { return '<button type="button" class="pc-b s" data-pc="inv" data-no="' + x.no + '">Open</button>'; } }], inv, "No invoices yet."), '<button type="button" class="pc-b s" data-pc="invcsv">⬇ CSV</button>');
        };
        C.acts.invcsv = function () { u.csv("pharmacy-invoices", [{ h: "Invoice", v: function (x) { return x.no; } }, { h: "Date", v: function (x) { return new Date(x.at).toISOString(); } }, { h: "Order", v: function (x) { return x.ord; } }, { h: "Payment", v: function (x) { return x.mode; } }, { h: "Total", v: function (x) { return x.total; } }, { h: "GST", v: function (x) { return x.lines.reduce(function (c, l) { return c + l.tax; }, 0).toFixed(2); } }], d.inv.filter(function (x) { return x.ph === me.k; })); };
        views.rep = function () {
          var inv = d.inv.filter(function (x) { return x.ph === me.k; }), days = [];
          for (var i = 6; i >= 0; i--) { var a = today0() - i * DAY, b2 = a + DAY; days.push([new Date(a).toLocaleDateString("en-IN", { weekday: "short", day: "numeric" }), Math.round(inv.filter(function (x) { return x.at >= a && x.at < b2; }).reduce(function (c, x) { return c + x.total; }, 0))]); }
          var top = {}; d.orders.filter(function (o) { return o.ph === me.k && o.disp.length; }).forEach(function (o) { o.disp.forEach(function (x) { if (!x.ret) top[x.m] = (top[x.m] || 0) + x.q; }); });
          var h1 = h1rows(function (o) { return o.ph === me.k; });
          return '<div class="pc-g2">' + u.card("Sales, last 7 days (₹)", u.bars(days, u.money)) + u.card("Most dispensed (units)", u.bars(Object.keys(top).map(function (k) { return [med(d, k).n, top[k]]; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 8))) + "</div>" +
            u.card("Schedule H1 register", u.table(h1cols, h1, "No H1 medicine dispensed yet."), '<button type="button" class="pc-b s" data-pc="h1csv">⬇ CSV</button>');
        };
        views.profile = function () {
          var auth = isH1Auth();
          return u.card("My profile", '<div class="pc-g2"><div><b>Name:</b> ' + esc(s.name) + "<br><b>Licence / reg. no.:</b> " + esc(s.id) + "<br><b>Mobile:</b> " + u.maskM(s.mobile) + "</div><div><b>Pharmacy:</b> " + esc(me.name) + "<br><b>District:</b> " + esc(me.dist) + "<br><b>Registration:</b> " + pill(s.verified ? "VERIFIED" : "PENDING VERIFICATION") + "</div></div>") +
            u.card("Schedule H1 authorisation", auth ? "<p>" + pill("AUTHORISED") + " Certificate " + esc(d.h1[String(s.id).toUpperCase()]) + ". This will be checked with the State Pharmacy Council once the registry is connected.</p>" :
              '<form data-f="h1f"><p style="margin-top:0">Schedule H1 medicines (for example some antibiotics) can only be dispensed by an authorised pharmacist, and every sale goes into the H1 register.</p><label for="pp-h">Authorisation certificate number</label><input id="pp-h" name="c" maxlength="30" style="width:100%;max-width:340px"><label class="pc-chk" style="display:flex;gap:8px;margin-top:10px"><input type="checkbox" name="ok"> I hold a valid authorisation and will keep the H1 register.</label><div class="pc-acts" style="margin-top:12px"><button class="pc-b p">Save authorisation</button></div></form>');
        };
        C.forms.h1f = function (f) { var v = u.formVals(f); if (v.c.length < 4 || !v.ok) return u.toast("Enter the certificate number and tick the box.", "err"); d.h1[String(s.id).toUpperCase()] = v.c.toUpperCase(); save(d); u.toast("H1 authorisation saved", "ok"); rerender(); };
        nav = [["home", "Home", "🏠"], ["orders", "Orders", "📥"], ["inv", "Inventory", "📦"], ["meds", "Medicines", "💊"], ["po", "Purchase orders", "🛒"], ["bill", "Billing", "🧾"], ["rep", "Reports", "📊"], ["profile", "My profile", "🪪"]];
      }

      /* ---- H1 register (shared) ---- */
      var h1cols = [{ h: "Date", v: function (r) { return u.fdt(r.t); } }, { h: "Order", v: function (r) { return r.o; } }, { h: "Patient", v: function (r) { return r.p; } }, { h: "Prescriber", v: function (r) { return r.doc; } }, { h: "Medicine", v: function (r) { return r.m; } }, { h: "Batch", v: function (r) { return r.b; } }, { h: "Qty", num: true, v: function (r) { return r.q; } }, { h: "Pharmacy", v: function (r) { return r.ph; } }];
      function h1rows(filter) {
        var out = [];
        d.orders.filter(filter).forEach(function (o) { var rd = o.hist.filter(function (h) { return h.s === "READY"; })[0]; o.disp.forEach(function (x) { if (med(d, x.m).sch === "H1" && !x.ret) out.push({ t: rd ? rd.t : o.t, o: o.id, p: o.who, doc: o.doc || "Uploaded Rx", m: med(d, x.m).n, b: x.no, q: x.q, ph: phOf(o).name }); }); });
        return out.sort(function (a, b) { return b.t - a.t; });
      }
      C.acts.h1csv = function () { u.csv("h1-register", h1cols.map(function (c) { return { h: c.h, v: c.v }; }), h1rows(function (o) { return s.role === "officer" ? phOf(o).dist.toLowerCase() === dist.toLowerCase() : o.ph === (me && me.k); })); };

      /* ================= DOCTOR ================= */
      if (s.role === "doctor") {
        var myRx = function () { return d.orders.filter(function (o) { return o.docId === String(s.id).toUpperCase(); }).sort(function (a, b) { return b.t - a.t; }); };
        var docName = /^dr\.?\s/i.test(s.name) ? s.name : "Dr. " + s.name;
        views.home = function () {
          var o = myRx();
          return (s.verified ? "" : regNote) +
            '<div class="pc-stats">' + u.stat("e-Prescriptions sent", o.length) + u.stat("Waiting at pharmacy", o.filter(function (x) { return ["SENT", "ACCEPTED", "READY"].indexOf(x.st) >= 0; }).length) + u.stat("Delivered to patient", o.filter(function (x) { return x.st === "DELIVERED"; }).length) + u.stat("Rejected / cancelled", o.filter(function (x) { return x.st === "REJECTED" || x.st === "CANCELLED"; }).length) + "</div>" +
            u.card("Recent e-prescriptions", u.table(rxCols, o.slice(0, 8), "You have not sent any e-prescription yet."), '<button type="button" class="pc-b p s" data-pc="nav" data-r="newrx">+ New e-prescription</button>');
        };
        var rxCols = [{ h: "Order", v: function (o) { return o.id; } }, { h: "Patient", v: function (o) { return o.who; } }, { h: "Medicines", v: itemsTxt }, { h: "Pharmacy", v: function (o) { return phOf(o).name; } }, { h: "Sent", v: function (o) { return u.fdt(o.t); } }, { h: "Status", html: function (o) { return pill(o.st); } }, { h: "", html: function (o) { return '<button type="button" class="pc-b s" data-pc="oview" data-id="' + o.id + '">View</button>'; } }];
        views.rx = function () { return u.card("My e-prescriptions", u.table(rxCols, myRx(), "No e-prescriptions yet.")); };
        views.pts = function () {
          var seen = {}, pts = [];
          myRx().forEach(function (o) { if (!seen[o.mob]) { seen[o.mob] = 1; pts.push({ n: o.who, m: o.mob, last: o.t, c: myRx().filter(function (x) { return x.mob === o.mob; }).length }); } });
          return u.card("My patients", u.table([{ h: "Patient", v: function (p) { return p.n; } }, { h: "Mobile", v: function (p) { return u.maskM(p.m); } }, { h: "Prescriptions", num: true, v: function (p) { return p.c; } }, { h: "Last", v: function (p) { return u.fdt(p.last); } }, { h: "", html: function (p) { return '<button type="button" class="pc-b s p" data-pc="rxfor" data-n="' + esc(p.n) + '" data-m="' + esc(p.m) + '">New e-Rx</button>'; } }], pts, "Patients appear here after you send their first e-prescription.")) +
            '<div class="pc-note">Full medical history is shown only after the patient gives consent through their ABHA app. Consent requests will work once the ABDM consent manager is connected.</div>';
        };
        var prefill = { n: "", m: "" };
        C.acts.rxfor = function (b) { prefill = { n: b.dataset.n, m: b.dataset.m }; window.BHPROV.go("newrx"); };
        var rowsN = 3;
        views.newrx = function () {
          var phs = Object.keys(d.ph).map(function (k) { return d.ph[k]; }).filter(function (p) { return p.dist.toLowerCase() === dist.toLowerCase(); });
          var medOpt = '<option value="">— choose —</option>' + d.meds.map(function (m) { return '<option value="' + m.id + '">' + esc(m.n) + " (" + m.sch + ")</option>"; }).join("");
          var rows = ""; for (var i = 0; i < rowsN; i++) rows += '<div style="display:grid;grid-template-columns:1fr 110px;gap:8px;margin-bottom:8px"><select name="m' + i + '" aria-label="Medicine ' + (i + 1) + '">' + medOpt + '</select><input name="q' + i + '" inputmode="numeric" placeholder="Qty" aria-label="Quantity ' + (i + 1) + '"></div>';
          var out = (s.verified ? "" : regNote) + u.card("New e-prescription", '<form data-f="rxf"><div class="pc-g2"><div><label style="display:block;font-weight:600;margin:0 0 4px" for="pp-p1">Patient name</label><input id="pp-p1" name="n" value="' + esc(prefill.n) + '" style="width:100%" maxlength="60"></div><div><label style="display:block;font-weight:600;margin:0 0 4px" for="pp-p2">Patient mobile</label><input id="pp-p2" name="mob" value="' + esc(prefill.m) + '" style="width:100%" inputmode="numeric" maxlength="10"></div></div>' +
            '<h4 style="margin:16px 0 8px">Medicines and quantity</h4>' + rows + '<button type="button" class="pc-b s" data-pc="rxrow">+ Add another medicine</button>' +
            '<div class="pc-note" style="margin-top:12px">Write dosage instructions on the prescription you give the patient during the consultation. The pharmacy receives the medicines and quantities.</div>' +
            '<label style="display:block;font-weight:600;margin:12px 0 4px" for="pp-p3">Send to pharmacy</label><select id="pp-p3" name="ph" style="width:100%">' + phs.map(function (p) { return '<option value="' + esc(p.k) + '">' + esc(p.name) + ", " + esc(p.dist) + "</option>"; }).join("") + "</select>" +
            '<label style="display:flex;gap:8px;margin-top:12px;align-items:flex-start"><input type="checkbox" name="ok"> The patient agreed to share this prescription with the chosen pharmacy.</label><div class="pc-acts" style="margin-top:14px"><button class="pc-b p">Send e-prescription</button></div></form>');
          prefill = { n: "", m: "" }; return out;
        };
        C.acts.rxrow = function () { if (rowsN < 8) { rowsN++; rerender(); } };
        C.forms.rxf = function (f) {
          var v = u.formVals(f), items = [], seen = {};
          if (v.n.length < 2) return u.toast("Enter the patient's name.", "err");
          if (!/^[6-9]\d{9}$/.test(v.mob)) return u.toast("Enter a valid 10-digit mobile number.", "err");
          for (var i = 0; i < rowsN; i++) { var m = v["m" + i], q = parseInt(v["q" + i], 10); if (!m) continue; if (!(q > 0) || q > 500) return u.toast("Enter a quantity between 1 and 500 for each medicine.", "err"); if (seen[m]) return u.toast("The same medicine is listed twice.", "err"); seen[m] = 1; items.push({ m: m, q: q }); }
          if (!items.length) return u.toast("Add at least one medicine.", "err");
          if (!v.ph) return u.toast("Choose a pharmacy.", "err");
          if (!v.ok) return u.toast("Please confirm the patient's consent.", "err");
          var o = { id: "ORD-" + (++d.n), ph: v.ph, who: v.n, mob: v.mob, src: "E-RX", ver: "VERIFIED", doc: docName, docId: String(s.id).toUpperCase(), docHpr: s.verified ? true : "pending", items: items, st: "SENT", t: Date.now(), hist: [{ s: "SENT", t: Date.now(), by: docName + " (e-prescription)" }], disp: [], consent: true };
          d.orders.push(o); save(d); rowsN = 3; u.toast("e-Prescription " + o.id + " sent to " + d.ph[v.ph].name, "ok"); window.BHPROV.go("rx");
        };
        nav = [["home", "Home", "🏠"], ["newrx", "New e-prescription", "✍️"], ["rx", "My e-prescriptions", "📄"], ["pts", "My patients", "🧑‍⚕️"]];
      }

      /* ================= DISTRICT OFFICER ================= */
      if (s.role === "officer") {
        var dph = function () { return Object.keys(d.ph).map(function (k) { return d.ph[k]; }).filter(function (p) { return p.dist.toLowerCase() === dist.toLowerCase(); }); };
        var perf = function () {
          return dph().map(function (p) {
            var o = d.orders.filter(function (x) { return x.ph === p.k; }), del = o.filter(function (x) { return x.st === "DELIVERED"; }), rej = o.filter(function (x) { return x.st === "REJECTED"; });
            var hrs = del.length ? del.reduce(function (a, x) { var h = x.hist.filter(function (y) { return y.s === "DELIVERED"; })[0]; return a + (h ? h.t - x.t : 0); }, 0) / del.length / 36e5 : 0;
            return { p: p, tot: o.length, del: del.length, rej: rej.length, open: o.filter(function (x) { return ["SENT", "ACCEPTED", "READY"].indexOf(x.st) >= 0; }).length, fill: del.length + rej.length ? Math.round(del.length / (del.length + rej.length) * 100) : 100, hrs: Math.round(hrs * 10) / 10, low: d.meds.filter(function (m) { return stockOf(p, m.id) < m.ro; }).length };
          });
        };
        var shortages = function () { var out = []; dph().forEach(function (p) { d.meds.forEach(function (m) { var a = stockOf(p, m.id); if (a < m.ro) out.push({ p: p.name, m: m.n, a: a, ro: m.ro, st: a === 0 ? "STOCK OUT" : "LOW" }); }); }); return out.sort(function (a, b) { return a.a - b.a; }); };
        views.ov = function () {
          var P = perf(), tot = P.reduce(function (a, x) { return a + x.tot; }, 0), del = P.reduce(function (a, x) { return a + x.del; }, 0), rej = P.reduce(function (a, x) { return a + x.rej; }, 0);
          var inv = d.inv.filter(function (x) { return d.ph[x.ph] && d.ph[x.ph].dist.toLowerCase() === dist.toLowerCase(); });
          var sch = {}; inv.forEach(function (x) { sch[x.mode] = (sch[x.mode] || 0) + x.total; });
          return '<div class="pc-note">You see only pharmacies in <b>' + esc(dist) + "</b> district. Pharmacies make changes; you monitor and download.</div>" +
            '<div class="pc-stats">' + u.stat("Pharmacies", P.length) + u.stat("Orders (7 days)", tot) + u.stat("Fill rate", (del + rej ? Math.round(del / (del + rej) * 100) : 100) + "%", "delivered ÷ (delivered + rejected)") + u.stat("Shortages", shortages().length, "medicine × pharmacy below reorder") + "</div>" +
            '<div class="pc-g2">' + u.card("Fill rate by pharmacy (%)", u.bars(P.map(function (x) { return [x.p.name, x.fill]; }), function (v) { return v + "%"; })) + u.card("Sales by payment / scheme (₹)", u.bars(Object.keys(sch).map(function (k) { return [k, Math.round(sch[k])]; }), u.money)) + "</div>";
        };
        views.perf = function () {
          return u.card("Pharmacy performance", u.table([{ h: "Pharmacy", v: function (x) { return x.p.name; } }, { h: "Orders", num: true, v: function (x) { return x.tot; } }, { h: "Delivered", num: true, v: function (x) { return x.del; } }, { h: "Rejected", num: true, v: function (x) { return x.rej; } }, { h: "Open", num: true, v: function (x) { return x.open; } }, { h: "Fill rate", num: true, v: function (x) { return x.fill + "%"; } }, { h: "Avg hrs to deliver", num: true, v: function (x) { return x.hrs; } }, { h: "Low-stock medicines", num: true, v: function (x) { return x.low; } }], perf()), '<button type="button" class="pc-b s" data-pc="pfcsv">⬇ CSV</button>');
        };
        C.acts.pfcsv = function () { u.csv("district-pharmacy-performance", [{ h: "Pharmacy", v: function (x) { return x.p.name; } }, { h: "Orders", v: function (x) { return x.tot; } }, { h: "Delivered", v: function (x) { return x.del; } }, { h: "Rejected", v: function (x) { return x.rej; } }, { h: "Fill rate %", v: function (x) { return x.fill; } }, { h: "Avg hrs", v: function (x) { return x.hrs; } }], perf()); };
        views.avail = function () {
          var P = dph();
          var cols = [{ h: "Medicine", v: function (m) { return m.n; } }].concat(P.map(function (p) { return { h: p.name, num: true, html: function (m) { var a = stockOf(p, m.id); return a === 0 ? pill("0") : a < m.ro ? pill("LOW " + a) : String(a); } }; }));
          return u.card("Medicine availability (usable stock)", u.table(cols, d.meds));
        };
        views.short = function () { return u.card("Shortages", u.table([{ h: "Pharmacy", v: function (r) { return r.p; } }, { h: "Medicine", v: function (r) { return r.m; } }, { h: "Stock", num: true, v: function (r) { return r.a; } }, { h: "Reorder at", num: true, v: function (r) { return r.ro; } }, { h: "Status", html: function (r) { return pill(r.st); } }], shortages(), "No shortages."), '<button type="button" class="pc-b s" data-pc="shcsv">⬇ CSV</button>'); };
        C.acts.shcsv = function () { u.csv("district-shortages", [{ h: "Pharmacy", v: function (r) { return r.p; } }, { h: "Medicine", v: function (r) { return r.m; } }, { h: "Stock", v: function (r) { return r.a; } }, { h: "Reorder at", v: function (r) { return r.ro; } }], shortages()); };
        views.h1 = function () { return u.card("Schedule H1 register (district)", u.table(h1cols, h1rows(function (o) { return phOf(o).dist.toLowerCase() === dist.toLowerCase(); }), "No H1 sales recorded."), '<button type="button" class="pc-b s" data-pc="h1csv">⬇ CSV</button>'); };
        nav = [["ov", "Overview", "🏠"], ["perf", "Pharmacy performance", "🏥"], ["avail", "Medicine availability", "💊"], ["short", "Shortages", "⚠️"], ["h1", "H1 register", "📒"]];
      }
      return { nav: nav, views: views };
    }
  });
})();
