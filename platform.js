/* ============================================================================
   Bharat HIE platform (in-portal). Themed login / registration with
   role-specific fields + role dashboards, backed by Supabase. Opens in-place
   on the portal (modal + full-screen overlay) — no separate page.
   The 111 service tiles are untouched. English UI.
   ========================================================================== */
(function () {
  "use strict";
  var URL = "https://hphkkxfjsyujffkibkiu.supabase.co";
  var KEY = "sb_publishable_R4xhMIugFvREAs01UFTFRg_AmQa8euQ";
  var SB = null;
  function sb() {
    if (SB) return SB;
    if (!(window.supabase && window.supabase.createClient)) return null;
    SB = window.supabase.createClient(URL, KEY, { auth: { persistSession: true, autoRefreshToken: true, storageKey: "bhx-auth" } });
    return SB;
  }

  /* ---------- roles + role-specific registration fields ---------- */
  var ROLES = [
    { k: "patient", label: "Patient / User", ic: "🧑", fields: [{ k: "abha", l: "ABHA number (optional)" }] },
    { k: "asha", label: "ASHA Worker", ic: "🧕", fields: [{ k: "reg_id", l: "ASHA ID" }, { k: "area", l: "Village / area" }] },
    { k: "phc", label: "PHC / AAM Centre", ic: "🏥", fields: [{ k: "facility", l: "Centre name" }, { k: "hfr", l: "Facility ID (HFR)" }, { k: "district", l: "District" }] },
    { k: "doctor", label: "Doctor", ic: "🩺", fields: [{ k: "license", l: "Medical license no (NMC / SMC)" }, { k: "spec", l: "Specialization" }] },
    { k: "pharmacy", label: "Pharmacy", ic: "💊", fields: [{ k: "facility", l: "Pharmacy name" }, { k: "license", l: "Drug licence no" }] },
    { k: "lab", label: "Pathology Lab", ic: "🧪", fields: [{ k: "facility", l: "Lab name" }, { k: "license", l: "Lab registration no" }] },
    { k: "bpo", label: "BPO / KPO", ic: "📞", fields: [{ k: "reg_id", l: "Employee ID" }, { k: "centre", l: "Call centre" }] },
    { k: "dist_hospital", label: "District Hospital", ic: "🏨", fields: [{ k: "facility", l: "Hospital name" }, { k: "hfr", l: "Facility ID (HFR)" }] },
    { k: "gov", label: "Government", ic: "🏛️", fields: [{ k: "designation", l: "Designation" }, { k: "level", l: "Level (Panchayat / Taluka / District / State / Country)" }, { k: "area", l: "Area name" }] },
    { k: "admin", label: "Admin", ic: "🛡️", fields: [{ k: "code", l: "Admin access code" }] }
  ];
  function roleDef(k) { for (var i = 0; i < ROLES.length; i++) if (ROLES[i].k === k) return ROLES[i]; return ROLES[0]; }

  /* ---------- tiny DOM helpers ---------- */
  function h(tag, attrs, kids) {
    var e = document.createElement(tag); attrs = attrs || {};
    for (var a in attrs) {
      if (a === "class") e.className = attrs[a];
      else if (a === "html") e.innerHTML = attrs[a];
      else if (a.slice(0, 2) === "on") e.addEventListener(a.slice(2), attrs[a]);
      else if (attrs[a] != null) e.setAttribute(a, attrs[a]);
    }
    (kids || []).forEach(function (k) { if (k == null) return; e.appendChild(typeof k === "string" ? document.createTextNode(k) : k); });
    return e;
  }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); }
  function fmt(t) { try { return new Date(t).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }); } catch (e) { return ""; } }
  function fmtD(t) { try { return new Date(t).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "2-digit" }); } catch (e) { return ""; } }

  /* ---------- data layer ---------- */
  function q(p) { return p.then(function (r) { return { data: r.data || null, error: r.error ? r.error.message : null }; }); }
  var DB = {
    profile: function (uid) { return q(sb().from("profiles").select("*").eq("id", uid).single()); },
    notifications: function () { return q(sb().from("notifications").select("*").order("created_at", { ascending: false }).limit(40)); },
    markRead: function (id) { return q(sb().from("notifications").update({ read: true }).eq("id", id)); },
    patients: function () { return q(sb().from("patients").select("*").order("created_at", { ascending: false }).limit(200)); },
    myPatient: function () { return q(sb().from("patients").select("*").order("created_at", { ascending: false }).limit(1).maybeSingle()); },
    createPatient: function (row) { return q(sb().from("patients").insert(row).select().single()); },
    screenings: function (pid) { var x = sb().from("screenings").select("*, patients(full_name, phone)").order("created_at", { ascending: false }).limit(100); if (pid) x = x.eq("patient_id", pid); return q(x); },
    createScreening: function (row) { return q(sb().from("screenings").insert(row).select().single()); },
    vitals: function (pid) { return q(sb().from("vitals").select("*").eq("patient_id", pid).order("recorded_at", { ascending: false }).limit(50)); },
    addVital: function (row) { return q(sb().from("vitals").insert(row).select().single()); },
    prescriptions: function (pid) { var x = sb().from("prescriptions").select("*, patients(full_name, phone)").order("created_at", { ascending: false }).limit(100); if (pid) x = x.eq("patient_id", pid); return q(x); },
    createConsultation: function (row) { return q(sb().from("consultations").insert(row).select().single()); },
    createPrescription: function (row) { return q(sb().from("prescriptions").insert(row).select().single()); },
    pharmacyOrders: function () { return q(sb().from("pharmacy_orders").select("*, patients(full_name, phone), prescriptions(medicines)").order("created_at", { ascending: false }).limit(100)); },
    updPharmacy: function (id, p) { return q(sb().from("pharmacy_orders").update(p).eq("id", id)); },
    labOrders: function () { return q(sb().from("lab_orders").select("*, patients(full_name, phone)").order("created_at", { ascending: false }).limit(100)); },
    updLab: function (id, p) { return q(sb().from("lab_orders").update(p).eq("id", id)); },
    referrals: function () { return q(sb().from("referrals").select("*, patients(full_name, phone, village, district)").order("created_at", { ascending: false }).limit(100)); },
    updReferral: function (id, p) { return q(sb().from("referrals").update(p).eq("id", id)); },
    stats: function () {
      function c(t, mod) { var x = sb().from(t).select("*", { count: "exact", head: true }); if (mod) x = mod(x); return x.then(function (r) { return r.count || 0; }); }
      return Promise.all([c("patients"), c("screenings"), c("screenings", function (x) { return x.eq("risk", "red"); }), c("referrals"), c("consultations")])
        .then(function (a) { return { patients: a[0], screenings: a[1], red: a[2], referrals: a[3], consults: a[4] }; });
    },
    geoPatients: function () { return q(sb().from("patients").select("id, full_name, phone, village, panchayat, taluka, district, state, created_at").limit(5000)); },
    geoScreenings: function () { return q(sb().from("screenings").select("risk, patients(village, panchayat, taluka, district, state)").limit(5000)); },
    hmisScreenings: function () { return q(sb().from("screenings").select("risk, bp_sys, bp_dia, blood_sugar, spo2, created_at, patients(district, taluka, panchayat)").limit(8000)); },
    hmisReferrals: function () { return q(sb().from("referrals").select("status, patients(district)").limit(5000)); },
    documents: function (pid) { return q(sb().from("documents").select("*").eq("patient_id", pid).order("created_at", { ascending: false }).limit(100)); },
    addDocument: function (row) { return q(sb().from("documents").insert(row).select().single()); },
    delDocument: function (id) { return q(sb().from("documents").delete().eq("id", id)); },
    appointments: function (pid) { var x = sb().from("appointments").select("*, patients(full_name, phone, village, district)").order("scheduled_at", { ascending: true }).limit(300); if (pid) x = x.eq("patient_id", pid); return q(x); },
    createAppointment: function (row) { return q(sb().from("appointments").insert(row).select().single()); },
    updAppointment: function (id, p) { return q(sb().from("appointments").update(p).eq("id", id)); },
    teleconsults: function (pid) { var x = sb().from("teleconsults").select("*, patients(full_name, phone, village, district)").order("created_at", { ascending: false }).limit(200); if (pid) x = x.eq("patient_id", pid); return q(x); },
    createTele: function (row) { return q(sb().from("teleconsults").insert(row).select().single()); },
    updTele: function (id, p) { return q(sb().from("teleconsults").update(p).eq("id", id)); },
    // MFine proxy (secrets stay in the `mfine` edge function; never in this file)
    mfine: function (op, body, id) {
      return sb().functions.invoke("mfine", { body: { op: op, body: body, id: id } }).then(function (r) {
        if (r.error) {
          var c = r.error.context;
          if (c && typeof c.json === "function") return c.json().then(function (j) { return { error: (j && j.error) || r.error.message }; }, function () { return { error: r.error.message }; });
          return { error: r.error.message };
        }
        var d = r.data || {};
        if (d.error) return { error: d.error };
        if (d.ok === false) { var m = d.data && (d.data.message || d.data.error); return { error: "MFine error " + (d.status || "") + (m ? ": " + m : ""), data: d.data }; }
        return { data: d.data };
      }, function (e) { return { error: (e && e.message) || String(e) }; });
    }
  };

  /* ---------- storage helpers (reports bucket) ---------- */
  function uploadReport(file, patient, title, kind) {
    var safe = (file.name || "file").replace(/[^\w.\-]+/g, "_");
    var path = patient.id + "/" + Date.now() + "_" + safe;
    return sb().storage.from("reports").upload(path, file, { contentType: file.type || "application/octet-stream", upsert: false })
      .then(function (r) {
        if (r.error) throw new Error(r.error.message);
        return DB.addDocument({ patient_id: patient.id, title: (title || "").trim() || file.name, kind: kind || "report", file_url: path });
      });
  }
  function openReport(path) {
    return sb().storage.from("reports").createSignedUrl(path, 3600).then(function (r) {
      if (r.error || !r.data) return null;
      return r.data.signedUrl;
    });
  }

  /* ---------- state ---------- */
  var state = { session: null, profile: null, overlay: null, dash: null };

  /* ====================================================================
     LOGIN / REGISTER MODAL
     ==================================================================== */
  function openModal(mode) {
    closeModal();
    var reg = mode === "register";
    var hashRole = (location.hash || "").toLowerCase().indexOf("admin") >= 0 ? "admin" : "patient";
    var cur = { role: hashRole };
    var ov = h("div", { class: "bhx-overlay bhx-scope", onclick: function (e) { if (e.target === ov) closeModal(); } });
    var modal = h("div", { class: "bhx-modal" });
    ov.appendChild(modal); document.body.appendChild(ov); state.overlay = ov;

    function render() {
      clear(modal);
      modal.appendChild(h("div", { class: "bhx-modal-head" }, [
        h("button", { class: "bhx-x", onclick: closeModal, "aria-label": "Close" }, ["×"]),
        h("h2", {}, ["Bharat HIE Portal"]),
        h("p", {}, ["One login for the whole health journey"])
      ]));
      var body = h("div", { class: "bhx-body" });
      modal.appendChild(body);

      var tabs = h("div", { class: "bhx-tabs" });
      ["login", "register"].forEach(function (m) {
        tabs.appendChild(h("button", { class: "bhx-tab" + (((m === "register") === reg) ? " on" : ""), onclick: function () { reg = (m === "register"); render(); } }, [m === "login" ? "Login" : "Register"]));
      });
      body.appendChild(tabs);

      var fields = {};
      if (reg) {
        body.appendChild(h("label", { class: "bhx-lbl" }, ["Who are you? (role)"]));
        var grid = h("div", { class: "bhx-roles" });
        ROLES.forEach(function (r) {
          grid.appendChild(h("button", { class: "bhx-role" + (cur.role === r.k ? " on" : ""), onclick: function () { cur.role = r.k; render(); } }, [
            h("span", { class: "ic" }, [r.ic]), r.label
          ]));
        });
        body.appendChild(grid);

        fields.full_name = input(body, "Full name", "Your name");
        fields.phone = input(body, "Mobile number", "+9198XXXXXXXX", "tel");

        var rd = roleDef(cur.role);
        if (rd.fields && rd.fields.length) {
          var box = h("div", { class: "bhx-rolefields" });
          fields._meta = {};
          rd.fields.forEach(function (f) { fields._meta[f.k] = input(box, f.l, f.l); });
          body.appendChild(box);
        }
      }
      fields.email = input(body, "Email", "you@email.com", "email");
      fields.password = input(body, "Password", "••••••••", "password");

      var msg = h("div", {});
      body.appendChild(msg);
      var btn = h("button", { class: "bhx-btn" }, [reg ? "Create account" : "Login"]);
      body.appendChild(btn);
      body.appendChild(h("div", { class: "bhx-note", html: '📱 OTP login by mobile number for patients turns on after SMS gateway setup. For now, all roles sign in with email + password.' }));

      btn.addEventListener("click", function () {
        msg.className = ""; msg.textContent = "";
        var email = (fields.email.value || "").trim(), password = fields.password.value || "";
        if (!sb()) { msg.className = "bhx-err"; msg.textContent = "Backend not reachable. Try again."; return; }
        btn.disabled = true; btn.textContent = reg ? "Creating…" : "Signing in…";
        var done = function (err, okTxt) {
          btn.disabled = false; btn.textContent = reg ? "Create account" : "Login";
          if (err) { msg.className = "bhx-err"; msg.textContent = "⚠️ " + err; }
          else if (okTxt) { msg.className = "bhx-ok"; msg.textContent = okTxt; }
        };
        if (reg) {
          var meta = {};
          if (fields._meta) for (var mk in fields._meta) meta[mk] = (fields._meta[mk].value || "").trim();
          if (!(fields.full_name.value || "").trim()) return done("Name is required");
          sb().auth.signUp({ email: email, password: password, options: { data: { full_name: fields.full_name.value.trim(), role: cur.role, phone: (fields.phone.value || "").trim(), meta: meta } } })
            .then(function (r) {
              if (r.error) return done(r.error.message);
              if (r.data && r.data.session) { afterAuth(); }
              else done(null, "Account created! You can log in now.");
            });
        } else {
          sb().auth.signInWithPassword({ email: email, password: password }).then(function (r) {
            if (r.error) return done(r.error.message);
            afterAuth();
          });
        }
      });
    }
    function input(parent, label, ph, type) {
      parent.appendChild(h("label", { class: "bhx-lbl" }, [label]));
      var el = h("input", { class: "bhx-input", placeholder: ph, type: type || "text" });
      parent.appendChild(el); return el;
    }
    render();
  }
  function closeModal() { if (state.overlay) { state.overlay.remove(); state.overlay = null; } }

  /* ====================================================================
     AUTH FLOW
     ==================================================================== */
  function afterAuth() {
    closeModal();
    sb().auth.getSession().then(function (r) {
      state.session = r.data.session;
      if (!state.session) { openModal("login"); return; }
      DB.profile(state.session.user.id).then(function (p) {
        state.profile = p.data || { role: "patient", full_name: state.session.user.email };
        renderDash();
      });
    });
  }
  function logout() { sb().auth.signOut().then(function () { state.session = null; state.profile = null; closeDash(); }); }
  function closeDash() { if (state.dash) { state.dash.remove(); state.dash = null; } }

  /* ====================================================================
     DASHBOARD SHELL
     ==================================================================== */
  function renderDash() {
    closeDash();
    var role = (state.profile && state.profile.role) || "patient";
    var rd = roleDef(role);
    var d = h("div", { class: "bhx-dash bhx-scope" }); state.dash = d; document.body.appendChild(d);
    var top = h("div", { class: "bhx-top" }, [
      h("div", { class: "bhx-flag" }, [h("i", { style: "background:#FF9933" }), h("i", { style: "background:#fff" }), h("i", { style: "background:#138808" })]),
      h("div", {}, [h("div", { class: "bhx-brand-t" }, ["Bharat HIE Portal"]), h("div", { class: "bhx-role-t" }, [rd.ic + " " + rd.label + " · " + ((state.profile && state.profile.full_name) || "User")])]),
      h("div", { class: "sp" }),
      h("button", { class: "bhx-backp", onclick: function () { closeDash(); } }, ["← Portal"]),
      h("button", { class: "bhx-logout", onclick: logout }, ["Logout"])
    ]);
    d.appendChild(top);
    var wrap = h("div", { class: "bhx-wrap" }); d.appendChild(wrap);
    d.scrollTop = 0;

    notifBar(wrap);
    if (role === "patient") patientDash(wrap);
    else if (role === "phc" || role === "asha") phcDash(wrap);
    else if (role === "doctor") doctorDash(wrap);
    else if (role === "pharmacy") pharmacyDash(wrap);
    else if (role === "lab") labDash(wrap);
    else if (role === "bpo") bpoDash(wrap);
    else if (role === "gov" || role === "admin") govDash(wrap, rd);
    else if (role === "dist_hospital") hmisDash(wrap, rd);
    else statsDash(wrap, rd);
  }

  function notifBar(wrap) {
    var card = h("div", { class: "bhx-card" });
    var head = h("div", { class: "bhx-between" }, [h("div", { class: "bhx-sec", style: "margin:0" }, ["🔔 Notifications"]), h("span", { class: "bhx-chip blue" }, ["…"])]);
    card.appendChild(head); wrap.appendChild(card);
    DB.notifications().then(function (r) {
      var list = r.data || []; var unread = list.filter(function (n) { return !n.read; }).length;
      head.lastChild.textContent = unread ? unread + " new" : "0";
      if (!list.length) { card.appendChild(h("div", { class: "bhx-empty" }, [h("span", { class: "e" }, ["🔕"]), "No notifications yet."])); return; }
      list.slice(0, 12).forEach(function (n) {
        var row = h("div", { class: "bhx-card", style: "margin:10px 0 0;cursor:pointer", onclick: function () { DB.markRead(n.id); row.style.opacity = ".6"; } }, [
          h("div", { class: "bhx-name", style: "font-size:13.5px" }, [n.title || ""]),
          n.body ? h("div", { class: "bhx-meta" }, [n.body]) : null,
          h("div", { class: "bhx-time" }, [fmt(n.created_at)])
        ]);
        card.appendChild(row);
      });
    });
  }

  /* ====================================================================
     PATIENT — HEALTH JOURNEY (no service modules)
     ==================================================================== */
  function patientDash(wrap) {
    wrap.appendChild(h("div", { class: "bhx-h" }, ["My health journey"]));
    var holder = h("div", {}); wrap.appendChild(holder);
    holder.appendChild(h("div", { class: "bhx-spin" }, ["Loading your record…"]));
    DB.myPatient().then(function (r) {
      clear(holder);
      var p = r.data && !Array.isArray(r.data) ? r.data : null;
      if (!p) {
        holder.appendChild(h("div", { class: "bhx-card" }, [
          h("div", { class: "bhx-empty" }, [h("span", { class: "e" }, ["📋"]),
            "Your record isn't linked yet. Ask your PHC / ASHA to register you with the same mobile number you logged in with — then your reports, vitals and prescriptions appear here."])
        ]));
        return;
      }
      Promise.all([DB.screenings(p.id), DB.vitals(p.id), DB.prescriptions(p.id), DB.documents(p.id)]).then(function (res) {
        var scr = (res[0].data || []).slice().reverse(); // oldest -> newest
        var vit = res[1].data || [];
        var rx = res[2].data || [];
        var docs = res[3].data || [];
        renderPatient(holder, p, scr, vit, rx, docs);
      });
    });
  }

  function renderPatient(holder, p, scr, vit, rx, docs) {
    // profile card
    holder.appendChild(h("div", { class: "bhx-card" }, [
      h("div", { class: "bhx-name", style: "font-size:17px" }, [p.full_name]),
      h("div", { class: "bhx-meta" }, [(p.phone || "") + "  ·  " + (p.village || p.district || "") + (p.age ? "  ·  " + p.age + "y" : "") + (p.abha_id ? "  ·  ABHA " + p.abha_id : "")])
    ]));

    // predictive analysis banner
    var pa = predict(scr);
    holder.appendChild(h("div", { class: "bhx-banner " + pa.cls }, [h("h3", {}, [pa.title]), h("p", {}, [pa.body])]));

    // appointments — book + upcoming
    holder.appendChild(h("div", { class: "bhx-sec" }, ["📅 Appointments"]));
    var apList = h("div", { style: "margin-top:4px" });
    function reloadAppts() { DB.appointments(p.id).then(function (r) { drawAppts(apList, r.data || [], false, reloadAppts); }); }
    bookApptForm(holder, p, reloadAppts);
    holder.appendChild(apList);
    reloadAppts();

    // teleconsultation (MFine video consult)
    teleSection(holder, p);

    // latest vitals tiles
    var last = scr.length ? scr[scr.length - 1] : null;
    if (last) {
      holder.appendChild(h("div", { class: "bhx-sec" }, ["🩺 Latest vitals"]));
      var tiles = h("div", { class: "bhx-tiles" });
      [["BP", (last.bp_sys || "–") + "/" + (last.bp_dia || "–"), "mmHg"], ["Pulse", last.pulse || "–", "bpm"], ["SpO₂", last.spo2 || "–", "%"], ["Sugar", last.blood_sugar || "–", "mg/dL"], ["Temp", last.temp_c || "–", "°C"]].forEach(function (t) {
        tiles.appendChild(h("div", { class: "bhx-tile" }, [h("div", { class: "l" }, [t[0]]), h("div", { class: "n", style: "font-size:22px;color:var(--bhx-brand)" }, [String(t[1])]), h("div", { class: "l" }, [t[2]])]));
      });
      holder.appendChild(tiles);
    }

    // health journey chart (BP sys/dia over time)
    holder.appendChild(h("div", { class: "bhx-sec" }, ["📈 Health journey — blood pressure"]));
    var bpPts = scr.filter(function (s) { return s.bp_sys; }).map(function (s) { return { t: s.created_at, sys: s.bp_sys, dia: s.bp_dia, risk: s.risk }; });
    if (bpPts.length >= 1) {
      var card1 = h("div", { class: "bhx-card" });
      card1.appendChild(lineChart([
        { label: "Systolic", color: "#0057B8", pts: bpPts.map(function (x) { return { t: x.t, v: x.sys, risk: x.risk }; }) },
        { label: "Diastolic", color: "#FF9933", pts: bpPts.map(function (x) { return { t: x.t, v: x.dia }; }) }
      ], "mmHg"));
      holder.appendChild(card1);
    } else holder.appendChild(h("div", { class: "bhx-card" }, [h("div", { class: "bhx-empty" }, ["No BP readings yet."])]));

    // sugar chart
    var sugPts = scr.filter(function (s) { return s.blood_sugar; }).map(function (s) { return { t: s.created_at, v: s.blood_sugar, risk: s.risk }; });
    if (sugPts.length >= 1) {
      holder.appendChild(h("div", { class: "bhx-sec" }, ["🩸 Blood sugar trend"]));
      var card2 = h("div", { class: "bhx-card" });
      card2.appendChild(lineChart([{ label: "Sugar", color: "#138808", pts: sugPts }], "mg/dL"));
      holder.appendChild(card2);
    }

    // prescriptions
    holder.appendChild(h("div", { class: "bhx-sec" }, ["💊 Prescriptions"]));
    if (!rx.length) holder.appendChild(h("div", { class: "bhx-card" }, [h("div", { class: "bhx-empty" }, ["No prescriptions yet."])]));
    rx.forEach(function (r) {
      var meds = (r.medicines || []).map(function (m) { return m.name || m; }).join(", ");
      var labs = (r.lab_tests || []).map(function (m) { return m.name || m; }).join(", ");
      holder.appendChild(h("div", { class: "bhx-card" }, [
        h("div", { class: "bhx-name", style: "font-size:14px" }, ["Rx · " + fmtD(r.created_at)]),
        meds ? h("div", { class: "bhx-meta" }, ["💊 " + meds]) : null,
        labs ? h("div", { class: "bhx-meta" }, ["🧪 " + labs]) : null,
        r.advice ? h("div", { class: "bhx-meta" }, ["📝 " + r.advice]) : null
      ]));
    });

    // PHR: reports timeline + self vitals
    holder.appendChild(h("div", { class: "bhx-sec" }, ["📄 Reports (PHR)"]));
    if (!scr.length) holder.appendChild(h("div", { class: "bhx-card" }, [h("div", { class: "bhx-empty" }, ["No screening reports yet."])]));
    scr.slice().reverse().forEach(function (s) {
      holder.appendChild(h("div", { class: "bhx-card" }, [
        h("div", { class: "bhx-between" }, [
          h("div", { class: "bhx-meta" }, ["BP " + (s.bp_sys || "–") + "/" + (s.bp_dia || "–") + " · Pulse " + (s.pulse || "–") + " · SpO₂ " + (s.spo2 || "–") + " · Sugar " + (s.blood_sugar || "–")]),
          riskChip(s.risk)
        ]),
        h("div", { class: "bhx-time" }, [fmt(s.created_at)])
      ]));
    });

    // uploaded documents & reports (PHR)
    holder.appendChild(h("div", { class: "bhx-sec" }, ["📎 My reports & documents"]));
    var dcard = h("div", { class: "bhx-card" });
    var dtitle = h("input", { class: "bhx-input", placeholder: "Report title (e.g. Blood test — Jan)" });
    var dkind = h("select", { class: "bhx-select", style: "max-width:none;margin-top:8px;width:100%" });
    [["report", "Lab / test report"], ["prescription", "Prescription"], ["scan", "Scan / X-ray"], ["discharge", "Discharge summary"], ["other", "Other"]].forEach(function (o) { dkind.appendChild(h("option", { value: o[0] }, [o[1]])); });
    var fileInput = h("input", { type: "file", accept: "application/pdf,image/*", style: "display:none" });
    var fname = h("span", { class: "bhx-fname" }, ["No file chosen"]);
    var pickBtn = h("label", { class: "bhx-btn ghost", style: "margin:0;display:inline-flex;width:auto;cursor:pointer;padding:9px 14px" }, ["📁 Choose file", fileInput]);
    fileInput.addEventListener("change", function () { fname.textContent = fileInput.files[0] ? fileInput.files[0].name : "No file chosen"; });
    var dmsg = h("div", {});
    var upBtn = h("button", { class: "bhx-btn", style: "margin-top:10px" }, ["Upload to my PHR"]);
    dcard.appendChild(dtitle); dcard.appendChild(dkind);
    dcard.appendChild(h("div", { style: "display:flex;align-items:center;gap:10px;margin-top:8px;flex-wrap:wrap" }, [pickBtn, fname]));
    dcard.appendChild(dmsg); dcard.appendChild(upBtn);
    dcard.appendChild(h("div", { class: "bhx-note" }, ["PDF or image, up to 10 MB. Files are stored securely and only you and your care team can open them."]));
    var dlist = h("div", { style: "margin-top:4px" }); dcard.appendChild(dlist);
    holder.appendChild(dcard);

    function drawDocs(arr) {
      clear(dlist);
      if (!arr.length) { dlist.appendChild(h("div", { class: "bhx-empty", style: "padding:14px" }, ["No documents uploaded yet."])); return; }
      arr.forEach(function (dd) {
        var acts = h("div", { style: "display:flex;gap:8px;flex:0 0 auto" });
        var viewB = h("button", { class: "bhx-btn ghost sm", onclick: function () { viewB.textContent = "…"; openReport(dd.file_url).then(function (u) { viewB.textContent = "View"; if (u) window.open(u, "_blank"); else alert("Could not open file."); }); } }, ["View"]);
        var delB = h("button", { class: "bhx-btn sm bhx-del", onclick: function () { delB.disabled = true; DB.delDocument(dd.id).then(reloadDocs); } }, ["Delete"]);
        acts.appendChild(viewB); acts.appendChild(delB);
        dlist.appendChild(h("div", { class: "bhx-docrow" }, [
          h("div", { style: "min-width:0" }, [h("div", { class: "bhx-name", style: "font-size:13.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" }, ["📄 " + (dd.title || "Document")]), h("div", { class: "bhx-time" }, [(dd.kind || "report") + " · " + fmt(dd.created_at)])]),
          acts
        ]));
      });
    }
    function reloadDocs() { DB.documents(p.id).then(function (r) { drawDocs(r.data || []); }); }
    drawDocs(docs || []);

    upBtn.addEventListener("click", function () {
      dmsg.className = ""; dmsg.textContent = "";
      var f = fileInput.files && fileInput.files[0];
      if (!f) { dmsg.className = "bhx-err"; dmsg.textContent = "Please choose a file first."; return; }
      if (f.size > 10 * 1024 * 1024) { dmsg.className = "bhx-err"; dmsg.textContent = "File too large (max 10 MB)."; return; }
      upBtn.disabled = true; upBtn.textContent = "Uploading…";
      uploadReport(f, p, dtitle.value, dkind.value).then(function () {
        upBtn.disabled = false; upBtn.textContent = "Upload to my PHR";
        dtitle.value = ""; fileInput.value = ""; fname.textContent = "No file chosen";
        dmsg.className = "bhx-ok"; dmsg.textContent = "✅ Uploaded to your PHR.";
        reloadDocs();
      }).catch(function (e) { upBtn.disabled = false; upBtn.textContent = "Upload to my PHR"; dmsg.className = "bhx-err"; dmsg.textContent = "⚠️ " + (e && e.message || "Upload failed"); });
    });

    // add a self-reported vital
    holder.appendChild(h("div", { class: "bhx-sec" }, ["➕ Add a vital"]));
    var vcard = h("div", { class: "bhx-card" });
    var kind = "bp";
    var pills = h("div", { style: "display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px" });
    ["bp", "sugar", "weight", "pulse"].forEach(function (k) {
      var pill = h("button", { class: "bhx-role" + (k === "bp" ? " on" : ""), onclick: function () { kind = k;[].forEach.call(pills.children, function (c) { c.className = "bhx-role"; }); pill.className = "bhx-role on"; } }, [k]);
      pills.appendChild(pill);
    });
    var vin = h("input", { class: "bhx-input", placeholder: "e.g. 130/85" });
    var vbtn = h("button", { class: "bhx-btn", style: "margin-top:10px" }, ["Add vital"]);
    vbtn.addEventListener("click", function () {
      if (!(vin.value || "").trim()) return;
      vbtn.disabled = true;
      DB.addVital({ patient_id: p.id, kind: kind, value_txt: vin.value.trim() }).then(function () { vin.value = ""; vbtn.disabled = false; vbtn.textContent = "Added ✓"; setTimeout(function () { vbtn.textContent = "Add vital"; }, 1200); });
    });
    vcard.appendChild(pills); vcard.appendChild(vin); vcard.appendChild(vbtn);
    if (vit.length) { vit.slice(0, 6).forEach(function (v) { vcard.appendChild(h("div", { class: "bhx-time", style: "margin-top:6px" }, ["• " + v.kind + ": " + (v.value_txt || v.value_num) + " — " + fmt(v.recorded_at)])); }); }
    holder.appendChild(vcard);
  }

  function predict(scr) {
    if (!scr.length) return { cls: "ok", title: "Start your journey", body: "No screenings yet. Visit your PHC / Ayushman Arogya Mandir for a free check-up." };
    var last = scr[scr.length - 1];
    var sysArr = scr.filter(function (s) { return s.bp_sys; }).map(function (s) { return s.bp_sys; });
    var trend = "";
    if (sysArr.length >= 2) { var d = sysArr[sysArr.length - 1] - sysArr[sysArr.length - 2]; trend = d > 4 ? " Your BP is trending up — reduce salt and recheck soon." : (d < -4 ? " Your BP is trending down — good progress." : " Your BP is holding steady."); }
    if (last.risk === "red") return { cls: "crit", title: "High risk — urgent follow-up advised", body: "Your latest screening shows critical values. Please consult a doctor immediately." + trend };
    if (last.risk === "elevated") return { cls: "warn", title: "Elevated — take action now", body: "Lifestyle changes (diet, 30-min walk, less salt) and a recheck in 2 weeks are advised." + trend };
    return { cls: "ok", title: "Stable — keep it up", body: "Your latest screening is in the normal range. Keep up healthy habits and regular check-ups." + trend };
  }

  /* ---------- SVG line chart (shared Y scale) ---------- */
  function lineChart(series, unit) {
    var W = 640, H = 220, pad = { l: 40, r: 12, t: 14, b: 26 };
    var all = []; series.forEach(function (s) { s.pts.forEach(function (p) { if (p.v != null) all.push(p.v); }); });
    var n = Math.max.apply(null, series.map(function (s) { return s.pts.length; }));
    var min = Math.min.apply(null, all), max = Math.max.apply(null, all);
    if (!isFinite(min)) { min = 0; max = 1; }
    var span = (max - min) || 1; min -= span * 0.12; max += span * 0.12;
    var iw = W - pad.l - pad.r, ih = H - pad.t - pad.b;
    function X(i) { return pad.l + (n <= 1 ? iw / 2 : (i / (n - 1)) * iw); }
    function Y(v) { return pad.t + ih - ((v - min) / (max - min)) * ih; }
    var svg = ['<svg class="bhx-chart" viewBox="0 0 ' + W + ' ' + H + '" xmlns="http://www.w3.org/2000/svg" role="img">'];
    // gridlines + y labels
    for (var g = 0; g <= 4; g++) {
      var vy = min + (max - min) * g / 4, yy = Y(vy);
      svg.push('<line x1="' + pad.l + '" y1="' + yy + '" x2="' + (W - pad.r) + '" y2="' + yy + '" stroke="#EDF2F8" stroke-width="1"/>');
      svg.push('<text x="' + (pad.l - 6) + '" y="' + (yy + 3) + '" text-anchor="end" font-size="9" fill="#90A1B4">' + Math.round(vy) + '</text>');
    }
    series.forEach(function (s) {
      var d = ""; s.pts.forEach(function (p, i) { if (p.v == null) return; d += (d ? " L" : "M") + X(i) + " " + Y(p.v); });
      svg.push('<path d="' + d + '" fill="none" stroke="' + s.color + '" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>');
      s.pts.forEach(function (p, i) {
        if (p.v == null) return;
        var col = p.risk === "red" ? "#C1121F" : (p.risk === "elevated" ? "#B45309" : s.color);
        svg.push('<circle cx="' + X(i) + '" cy="' + Y(p.v) + '" r="3.4" fill="#fff" stroke="' + col + '" stroke-width="2"/>');
      });
    });
    // x labels (first/last date)
    var firstT = series[0].pts[0] && series[0].pts[0].t, lastT = series[0].pts[series[0].pts.length - 1] && series[0].pts[series[0].pts.length - 1].t;
    if (firstT) svg.push('<text x="' + pad.l + '" y="' + (H - 8) + '" font-size="9" fill="#90A1B4">' + fmtD(firstT) + '</text>');
    if (lastT) svg.push('<text x="' + (W - pad.r) + '" y="' + (H - 8) + '" text-anchor="end" font-size="9" fill="#90A1B4">' + fmtD(lastT) + '</text>');
    svg.push('</svg>');
    var box = h("div", {});
    box.innerHTML = svg.join("");
    var leg = h("div", { class: "bhx-legend" });
    series.forEach(function (s) { leg.appendChild(h("span", {}, [h("i", { style: "background:" + s.color }), s.label])); });
    leg.appendChild(h("span", {}, [unit]));
    box.appendChild(leg);
    return box;
  }

  function riskChip(risk) {
    var m = { red: ["red", "RED"], elevated: ["amber", "ELEVATED"], normal: ["green", "NORMAL"] };
    var x = m[risk] || ["blue", (risk || "—").toUpperCase()];
    return h("span", { class: "bhx-chip " + x[0] }, [x[1]]);
  }

  /* ====================================================================
     APPOINTMENTS — shared booking form + list (patient books, staff manage)
     ==================================================================== */
  function ymd(d) { return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
  function apptTimes() { var out = []; for (var hh = 9; hh <= 16; hh++) { out.push(("0" + hh).slice(-2) + ":00"); if (hh < 16) out.push(("0" + hh).slice(-2) + ":30"); } return out; }
  function apptChip(st) {
    var m = { booked: ["blue", "BOOKED"], confirmed: ["green", "CONFIRMED"], completed: ["green", "COMPLETED"], cancelled: ["red", "CANCELLED"] };
    var x = m[st] || ["blue", (st || "booked").toUpperCase()];
    return h("span", { class: "bhx-chip " + x[0] }, [x[1]]);
  }

  function bookApptForm(host, patient, onDone) {
    var card = h("div", { class: "bhx-card" });
    card.appendChild(h("div", { class: "bhx-name", style: "font-size:14px;margin-bottom:6px" }, ["📅 Book an appointment"]));
    var fac = inp(card, "Facility / clinic", "Nearest PHC / Ayushman Arogya Mandir");
    if (patient.district) fac.value = patient.district + " PHC / Ayushman Arogya Mandir";
    var dcol = h("div", {}); dcol.appendChild(h("label", { class: "bhx-lbl" }, ["Date"]));
    var dIn = h("input", { class: "bhx-input", type: "date" }); dIn.value = ymd(new Date(Date.now() + 86400000)); dIn.min = ymd(new Date()); dcol.appendChild(dIn);
    var tcol = h("div", {}); tcol.appendChild(h("label", { class: "bhx-lbl" }, ["Time"]));
    var tSel = h("select", { class: "bhx-select", style: "width:100%;max-width:none" });
    apptTimes().forEach(function (tt) { tSel.appendChild(h("option", { value: tt }, [tt])); });
    tSel.value = "10:00"; tcol.appendChild(tSel);
    card.appendChild(h("div", { class: "bhx-row" }, [dcol, tcol]));
    var reason = inp(card, "Reason (optional)", "Follow-up, BP check, fever…");
    var msg = h("div", {}); card.appendChild(msg);
    var btn = h("button", { class: "bhx-btn", style: "margin-top:10px" }, ["Book appointment"]); card.appendChild(btn);
    btn.addEventListener("click", function () {
      msg.className = ""; msg.textContent = "";
      if (!dIn.value) { msg.className = "bhx-err"; msg.textContent = "Please pick a date."; return; }
      var iso; try { iso = new Date(dIn.value + "T" + tSel.value + ":00").toISOString(); } catch (e) { msg.className = "bhx-err"; msg.textContent = "Invalid date/time."; return; }
      btn.disabled = true; btn.textContent = "Booking…";
      DB.createAppointment({ patient_id: patient.id, facility_name: (fac.value || "").trim() || null, kind: "opd", reason: (reason.value || "").trim() || null, scheduled_at: iso, status: "booked", booked_by: (state.profile && state.profile.id) || null })
        .then(function (r) {
          btn.disabled = false; btn.textContent = "Book appointment";
          if (r.error) { msg.className = "bhx-err"; msg.textContent = "⚠️ " + r.error; return; }
          reason.value = ""; msg.className = "bhx-ok"; msg.textContent = "✅ Appointment booked.";
          onDone && onDone();
        });
    });
    host.appendChild(card);
  }

  function drawAppts(host, rows, staff, onChange) {
    clear(host);
    if (!rows.length) { host.appendChild(h("div", { class: "bhx-card" }, [h("div", { class: "bhx-empty" }, [h("span", { class: "e" }, ["📅"]), staff ? "No appointments scheduled." : "No appointments yet. Book one above."])])); return; }
    rows.forEach(function (a) {
      var who = staff ? ((a.patients && a.patients.full_name) || "Patient") : (a.facility_name || "Clinic");
      var sub = staff ? (((a.patients && a.patients.phone) || "") + (a.facility_name ? " · " + a.facility_name : "")) : "";
      var card = h("div", { class: "bhx-card" }, [
        h("div", { class: "bhx-between" }, [
          h("div", {}, [
            h("div", { class: "bhx-name" }, [who]),
            h("div", { class: "bhx-meta" }, ["🗓️ " + fmt(a.scheduled_at) + (a.kind === "follow_up" ? " · follow-up" : "") + (a.reason ? " · " + a.reason : "")]),
            sub ? h("div", { class: "bhx-time" }, [sub]) : null
          ]),
          apptChip(a.status)
        ])
      ]);
      var active = a.status === "booked" || a.status === "confirmed";
      if (active) {
        var row = h("div", { style: "display:flex;gap:8px;margin-top:10px;flex-wrap:wrap" });
        if (staff) {
          if (a.status === "booked") row.appendChild(h("button", { class: "bhx-btn green sm", onclick: function () { DB.updAppointment(a.id, { status: "confirmed" }).then(onChange); } }, ["Confirm"]));
          row.appendChild(h("button", { class: "bhx-btn sm", onclick: function () { DB.updAppointment(a.id, { status: "completed" }).then(onChange); } }, ["Mark done"]));
        }
        row.appendChild(h("button", { class: "bhx-btn sm bhx-del", onclick: function () { DB.updAppointment(a.id, { status: "cancelled" }).then(onChange); } }, ["Cancel"]));
        card.appendChild(row);
      }
      host.appendChild(card);
    });
  }

  /* ====================================================================
     TELECONSULTATION (MFine) — patient books a video consult; secrets stay
     server-side in the `mfine` edge function. See teleconsults_setup.sql.
     ==================================================================== */
  function mfPhone(raw) { var d = String(raw || "").replace(/\D/g, ""); if (d.length === 10) return "91" + d; if (d.length === 11 && d[0] === "0") return "91" + d.slice(1); if (d.length === 12 && d.slice(0, 2) === "91") return d; return d; }
  function mfUserDetails(p) {
    var dob = p.dob ? (p.dob + " 00:00:00") : (p.age ? ((new Date().getFullYear() - p.age) + "-01-01 00:00:00") : "1990-01-01 00:00:00");
    var gender = p.gender ? (String(p.gender)[0].toUpperCase() + String(p.gender).slice(1).toLowerCase()) : "Male";
    var ud = { name: p.full_name || "Patient", phone: mfPhone(p.phone), gender: gender, dateOfBirth: dob };
    if (p.email) ud.email = p.email;
    ud.profileDetails = { name: p.full_name || "Patient", dateOfBirth: dob, gender: gender, relation: "Self" };
    return ud;
  }
  function mfList(d) { if (!d) return []; var a = Array.isArray(d) ? d : (d.data || d.list || d.specializations || d.doctors || d.items || d.result || d.records || []); return Array.isArray(a) ? a : []; }
  function mfId(o) { return o.id || o.specializationId || o.doctorId || o._id || o.code || o.value; }
  function mfName(o, fb) { return o.name || o.title || o.label || o.fullName || o.displayName || fb || ""; }
  function mfJoinUrl(chatUrl, userId, accessToken, refreshId) {
    if (!chatUrl) return null;
    var base = /^https?:\/\//.test(chatUrl) ? chatUrl : ("https://" + chatUrl);
    var sep = base.indexOf("?") >= 0 ? "&" : "?";
    return base + sep + "userId=" + encodeURIComponent(userId || "") + "&accessToken=" + encodeURIComponent(accessToken || "") + "&refreshToken=" + encodeURIComponent(refreshId || "");
  }

  function drawTele(host, rows, patientForJoin, onChange) {
    clear(host);
    var staff = !patientForJoin;
    if (!rows.length) { host.appendChild(h("div", { class: "bhx-card" }, [h("div", { class: "bhx-empty" }, [h("span", { class: "e" }, ["📹"]), staff ? "No video consultations yet." : "No video consultations yet. Book one above."])])); return; }
    rows.forEach(function (t) {
      var who = staff ? ((t.patients && t.patients.full_name) || "Patient") : (t.doctor_name || "Doctor");
      var meta = (t.specialization ? t.specialization + " · " : "") + "📹 " + (t.scheduled_at ? fmt(t.scheduled_at) : fmtD(t.created_at));
      var card = h("div", { class: "bhx-card" }, [
        h("div", { class: "bhx-between" }, [
          h("div", {}, [
            h("div", { class: "bhx-name" }, [who]),
            h("div", { class: "bhx-meta" }, [meta]),
            staff && t.patients ? h("div", { class: "bhx-time" }, [(t.patients.phone || "")]) : null
          ]),
          apptChip(t.status)
        ])
      ]);
      if (t.prescription_url) card.appendChild(h("a", { class: "bhx-btn ghost sm", href: t.prescription_url, target: "_blank", style: "display:inline-flex;width:auto;text-decoration:none;margin-top:10px" }, ["📄 Prescription"]));
      if (patientForJoin && t.chat_room_url && t.status !== "cancelled" && t.status !== "completed") {
        var jb = h("button", { class: "bhx-btn sm", style: "margin-top:10px" }, ["📹 Join consult"]);
        jb.addEventListener("click", function () {
          jb.disabled = true; jb.textContent = "Starting…";
          DB.mfine("login", { userDetails: mfUserDetails(patientForJoin) }).then(function (r) {
            jb.disabled = false; jb.textContent = "📹 Join consult";
            if (r.error) { alert("Could not start the consult:\n\n" + r.error); return; }
            var d = r.data || {};
            var u = mfJoinUrl(t.chat_room_url, d.userId || t.mfine_user_id, d.accessToken, d.refreshToken && d.refreshToken.id);
            if (u) window.open(u, "_blank"); else alert("Consult link is unavailable.");
          });
        });
        card.appendChild(jb);
      }
      host.appendChild(card);
    });
  }

  function teleSection(holder, p) {
    holder.appendChild(h("div", { class: "bhx-sec" }, ["📹 Video consultation"]));
    var card = h("div", { class: "bhx-card" });
    var flow = h("div", {});
    var startBtn = h("button", { class: "bhx-btn" }, ["📹 Book a video consultation"]);
    card.appendChild(flow); card.appendChild(startBtn);
    holder.appendChild(card);
    card.appendChild(h("div", { class: "bhx-note" }, ["Consult a doctor by video through MFine. You'll get a secure link to join; your prescription appears in your PHR after the consult."]));
    var listHost = h("div", { style: "margin-top:4px" }); holder.appendChild(listHost);
    function reloadList() { DB.teleconsults(p.id).then(function (r) { drawTele(listHost, r.data || [], p, reloadList); }); }
    reloadList();

    function addCancel(label) { flow.appendChild(h("button", { class: "bhx-btn ghost sm", style: "margin-top:10px", onclick: function () { clear(flow); startBtn.style.display = ""; } }, [label || "Cancel"])); }

    startBtn.addEventListener("click", function () {
      startBtn.style.display = "none"; clear(flow);
      var m = h("div", { class: "bhx-note" }, ["Loading specializations…"]); flow.appendChild(m);
      DB.mfine("specializations").then(function (r) {
        clear(flow);
        if (r.error) { flow.appendChild(h("div", { class: "bhx-err" }, ["⚠️ " + r.error])); addCancel(); return; }
        var specs = mfList(r.data);
        if (!specs.length) { flow.appendChild(h("div", { class: "bhx-empty" }, ["No specializations available."])); addCancel(); return; }
        flow.appendChild(h("label", { class: "bhx-lbl" }, ["1. Choose a specialization"]));
        var sel = h("select", { class: "bhx-select", style: "width:100%;max-width:none" });
        sel.appendChild(h("option", { value: "" }, ["Select…"]));
        specs.forEach(function (s) { sel.appendChild(h("option", { value: mfId(s) }, [mfName(s, mfId(s))])); });
        flow.appendChild(sel);
        var dHost = h("div", { style: "margin-top:10px" }); flow.appendChild(dHost);
        sel.addEventListener("change", function () { if (sel.value) loadDoctors(sel.value, sel.options[sel.selectedIndex].text, dHost); else clear(dHost); });
        addCancel();
      });
    });

    function loadDoctors(specId, specName, dHost) {
      clear(dHost); dHost.appendChild(h("div", { class: "bhx-note" }, ["Loading doctors…"]));
      DB.mfine("doctors", { userDetails: mfUserDetails(p), filters: [{ selectedItems: [{ specializationId: specId }] }] }).then(function (r) {
        clear(dHost);
        if (r.error) { dHost.appendChild(h("div", { class: "bhx-err" }, ["⚠️ " + r.error])); return; }
        var docs = mfList(r.data);
        if (!docs.length) { dHost.appendChild(h("div", { class: "bhx-empty" }, ["No doctors found for this specialization."])); return; }
        dHost.appendChild(h("label", { class: "bhx-lbl" }, ["2. Choose a doctor"]));
        docs.forEach(function (doc) {
          var id = mfId(doc), nm = mfName(doc, "Doctor");
          var sub = [doc.specialization || doc.specializationName || specName, (doc.experience || doc.experienceYears) ? (doc.experience || doc.experienceYears) + " yrs" : null, (doc.fee || doc.consultationFee || doc.price) ? ("₹" + (doc.fee || doc.consultationFee || doc.price)) : null].filter(Boolean).join(" · ");
          dHost.appendChild(h("div", { class: "bhx-drill" }, [
            h("div", { class: "bhx-drill-main" }, [h("div", { class: "bhx-name" }, [nm]), sub ? h("div", { class: "bhx-meta" }, [sub]) : null]),
            h("button", { class: "bhx-btn green sm", onclick: function () { createCase(id, nm, specName); } }, ["Book"])
          ]));
        });
      });
    }

    function createCase(doctorId, doctorName, specName) {
      clear(flow); flow.appendChild(h("div", { class: "bhx-note" }, ["Creating your consultation…"]));
      DB.mfine("createCase", { userDetails: mfUserDetails(p), doctorId: doctorId }).then(function (r) {
        clear(flow);
        if (r.error) { flow.appendChild(h("div", { class: "bhx-err" }, ["⚠️ " + r.error])); addCancel(); return; }
        var d = r.data || {}; var dd = d.data || d;
        var caseId = dd.caseId || dd.case_id, chatUrl = dd.chatRoomUrl || dd.chat_room_url, userId = dd.userId, token = dd.accessToken, refreshId = dd.refreshToken && dd.refreshToken.id;
        DB.createTele({ patient_id: p.id, case_id: caseId || null, chat_room_url: chatUrl || null, mfine_user_id: userId || null, specialization: specName || null, doctor_name: doctorName || null, status: "created", created_by: (state.profile && state.profile.id) || null }).then(reloadList);
        flow.appendChild(h("div", { class: "bhx-ok" }, ["✅ Consultation booked with " + (doctorName || "doctor") + "."]));
        var join = mfJoinUrl(chatUrl, userId, token, refreshId);
        if (join) flow.appendChild(h("a", { class: "bhx-btn", href: join, target: "_blank", style: "display:inline-flex;width:auto;text-decoration:none;margin-top:8px" }, ["📹 Join video consult now"]));
        else flow.appendChild(h("div", { class: "bhx-note" }, ["Booked. Use \"Join consult\" below when the doctor is ready."]));
        addCancel("Done");
      });
    }
  }

  /* ====================================================================
     PHC / ASHA
     ==================================================================== */
  function phcDash(wrap) {
    wrap.appendChild(h("div", { class: "bhx-h" }, ["Register a patient"]));
    var form = h("div", { class: "bhx-card" });
    var fn = inp(form, "Name", "Patient's name");
    var ph = inp(form, "Mobile", "+9198XXXXXXXX", "tel");
    var roww = h("div", { class: "bhx-row" }); form.appendChild(roww);
    var ag = inp(roww, "Age", "45"); var vl = inp(roww, "Village", "Village");
    var pmeta = (state.profile && state.profile.meta) || {};
    var r1 = h("div", { class: "bhx-row" }); form.appendChild(r1);
    var st = inp(r1, "State", "State"); var di = inp(r1, "District", "District");
    var r2 = h("div", { class: "bhx-row" }); form.appendChild(r2);
    var tk = inp(r2, "Taluka / Block", "Taluka"); var pn = inp(r2, "Gram Panchayat", "Panchayat");
    if (pmeta.district) di.value = pmeta.district;
    var msg = h("div", {}); form.appendChild(msg);
    var btn = h("button", { class: "bhx-btn" }, ["Register patient"]); form.appendChild(btn);
    wrap.appendChild(form);
    wrap.appendChild(h("div", { class: "bhx-h" }, ["Upcoming appointments"]));
    var apSec = h("div", {}); wrap.appendChild(apSec);
    function reloadAp() { DB.appointments().then(function (r) { drawAppts(apSec, (r.data || []).filter(function (a) { return a.status === "booked" || a.status === "confirmed"; }), true, reloadAp); }); }
    reloadAp();
    var listSec = h("div", { style: "margin-top:16px" }); wrap.appendChild(listSec);
    function reload() {
      clear(listSec);
      listSec.appendChild(h("div", { class: "bhx-sec" }, ["🧑‍🤝‍🧑 Patients"]));
      DB.patients().then(function (r) {
        var list = r.data || [];
        if (!list.length) { listSec.appendChild(h("div", { class: "bhx-card" }, [h("div", { class: "bhx-empty" }, [h("span", { class: "e" }, ["🧑"]), "No patients yet. Register one above."])])); return; }
        list.forEach(function (p) {
          var card = h("div", { class: "bhx-card" });
          var sform = h("div", {});
          card.appendChild(h("div", { class: "bhx-between" }, [
            h("div", {}, [h("div", { class: "bhx-name" }, [p.full_name]), h("div", { class: "bhx-meta" }, [(p.phone || "no phone") + " · " + (p.village || "—") + (p.age ? " · " + p.age + "y" : "")])]),
            h("button", { class: "bhx-btn green sm", onclick: function () { if (sform.firstChild) { clear(sform); } else screeningForm(sform, p, reload); } }, ["Screening"])
          ]));
          card.appendChild(sform); listSec.appendChild(card);
        });
      });
    }
    btn.addEventListener("click", function () {
      msg.textContent = ""; if (!(fn.value || "").trim()) { msg.className = "bhx-err"; msg.textContent = "Name is required"; return; }
      btn.disabled = true;
      DB.createPatient({ full_name: fn.value.trim(), phone: (ph.value || "").trim(), age: ag.value ? parseInt(ag.value) : null, village: (vl.value || "").trim(), panchayat: (pn.value || "").trim() || null, taluka: (tk.value || "").trim() || null, district: (di.value || "").trim() || null, state: (st.value || "").trim() || null, centre_id: (state.profile && state.profile.centre_id) || null })
        .then(function (r) { btn.disabled = false; if (r.error) { msg.className = "bhx-err"; msg.textContent = r.error; return; } fn.value = ph.value = ag.value = vl.value = pn.value = tk.value = ""; msg.className = "bhx-ok"; msg.textContent = "✅ Patient registered!"; reload(); });
    });
    reload();
  }

  function screeningForm(host, patient, onDone) {
    var v = {};
    host.appendChild(h("div", { class: "bhx-sec", style: "margin-top:12px" }, ["🩺 Screening — " + patient.full_name]));
    var g1 = h("div", { class: "bhx-grid3" }); host.appendChild(g1);
    v.bp_sys = mini(g1, "BP Sys"); v.bp_dia = mini(g1, "BP Dia"); v.pulse = mini(g1, "Pulse");
    var g2 = h("div", { class: "bhx-grid3" }); host.appendChild(g2);
    v.temp_c = mini(g2, "Temp °C"); v.spo2 = mini(g2, "SpO₂ %"); v.blood_sugar = mini(g2, "Sugar");
    v.ecg_note = inp(host, "ECG note", "Normal / abnormal");
    var msg = h("div", {}); host.appendChild(msg);
    var btn = h("button", { class: "bhx-btn green", onclick: save }, ["Submit screening → report"]); host.appendChild(btn);
    host.appendChild(h("div", { class: "bhx-note" }, ["Red / elevated risk is detected automatically and the doctor is notified."]));
    function num(x) { return x.value === "" ? null : Number(x.value); }
    function save() {
      btn.disabled = true; msg.textContent = "";
      DB.createScreening({ patient_id: patient.id, centre_id: (state.profile && state.profile.centre_id) || null, performed_by: state.profile && state.profile.id, bp_sys: num(v.bp_sys), bp_dia: num(v.bp_dia), pulse: num(v.pulse), temp_c: num(v.temp_c), spo2: num(v.spo2), blood_sugar: num(v.blood_sugar), ecg_note: v.ecg_note.value || null })
        .then(function (r) { btn.disabled = false; if (r.error) { msg.className = "bhx-err"; msg.textContent = "⚠️ " + r.error; return; } onDone && onDone(); });
    }
  }

  /* ====================================================================
     DOCTOR
     ==================================================================== */
  function doctorDash(wrap) {
    wrap.appendChild(h("div", { class: "bhx-h" }, ["Upcoming appointments"]));
    var apSec = h("div", {}); wrap.appendChild(apSec);
    function reloadAp() { DB.appointments().then(function (r) { drawAppts(apSec, (r.data || []).filter(function (a) { return a.status === "booked" || a.status === "confirmed"; }), true, reloadAp); }); }
    reloadAp();
    wrap.appendChild(h("div", { class: "bhx-h" }, ["Video consultations"]));
    var tSec = h("div", {}); wrap.appendChild(tSec);
    function reloadTe() { DB.teleconsults().then(function (r) { drawTele(tSec, r.data || [], null, reloadTe); }); }
    reloadTe();
    wrap.appendChild(h("div", { class: "bhx-h" }, ["Incoming screenings"]));
    var sec = h("div", {}); wrap.appendChild(sec);
    function reload() {
      clear(sec);
      DB.screenings().then(function (r) {
        var list = r.data || [];
        if (!list.length) { sec.appendChild(h("div", { class: "bhx-card" }, [h("div", { class: "bhx-empty" }, [h("span", { class: "e" }, ["🩺"]), "No screenings have come in yet."])])); return; }
        list.forEach(function (s) {
          var card = h("div", { class: "bhx-card" }); var rxHost = h("div", {});
          card.appendChild(h("div", { class: "bhx-between" }, [
            h("div", {}, [h("div", { class: "bhx-name" }, [(s.patients && s.patients.full_name) || "Patient"]), h("div", { class: "bhx-meta" }, ["BP " + (s.bp_sys || "–") + "/" + (s.bp_dia || "–") + " · Pulse " + (s.pulse || "–") + " · SpO₂ " + (s.spo2 || "–") + " · Sugar " + (s.blood_sugar || "–")]), h("div", { class: "bhx-time" }, [fmt(s.created_at)])]),
            riskChip(s.risk)
          ]));
          card.appendChild(h("button", { class: "bhx-btn sm", style: "margin-top:10px", onclick: function () { if (rxHost.firstChild) clear(rxHost); else rxForm(rxHost, s, reload); } }, ["Consult + Prescription"]));
          card.appendChild(rxHost); sec.appendChild(card);
        });
      });
    }
    reload();
  }
  function rxForm(host, s, onDone) {
    host.appendChild(h("div", { class: "bhx-sec", style: "margin-top:12px" }, ["💊 Prescription"]));
    var meds = inp(host, "Medicines (comma / line separated)", "Amlodipine 5mg, Metformin 500mg");
    var labs = inp(host, "Lab tests", "HbA1c, Lipid profile");
    var adv = inp(host, "Advice", "Low salt, 30 min walk");
    var msg = h("div", {}); host.appendChild(msg);
    var btn = h("button", { class: "bhx-btn green", onclick: save }, ["Save → notify patient + pharmacy + lab"]); host.appendChild(btn);
    function arr(t) { return (t.value || "").split(/[\n,]/).map(function (x) { return x.trim(); }).filter(Boolean).map(function (name) { return { name: name }; }); }
    function save() {
      btn.disabled = true; msg.textContent = "";
      DB.createConsultation({ patient_id: s.patient_id, doctor_id: state.profile && state.profile.id, screening_id: s.id, status: "completed", doctor_notes: adv.value })
        .then(function (c) {
          if (c.error) { btn.disabled = false; msg.className = "bhx-err"; msg.textContent = "⚠️ " + c.error; return; }
          DB.createPrescription({ consultation_id: c.data.id, patient_id: s.patient_id, doctor_id: state.profile && state.profile.id, medicines: arr(meds), lab_tests: arr(labs), advice: adv.value })
            .then(function (r) { btn.disabled = false; if (r.error) { msg.className = "bhx-err"; msg.textContent = "⚠️ " + r.error; return; } onDone && onDone(); });
        });
    }
  }

  /* ====================================================================
     PHARMACY / LAB / BPO / STATS
     ==================================================================== */
  function orderDash(wrap, title, emoji, loader, updater, medsOf) {
    wrap.appendChild(h("div", { class: "bhx-h" }, [title]));
    var sec = h("div", {}); wrap.appendChild(sec);
    function reload() {
      clear(sec);
      loader().then(function (r) {
        var list = r.data || [];
        if (!list.length) { sec.appendChild(h("div", { class: "bhx-card" }, [h("div", { class: "bhx-empty" }, [h("span", { class: "e" }, [emoji]), "Nothing yet."])])); return; }
        list.forEach(function (o) {
          var fulfilled = o.status === "fulfilled";
          var card = h("div", { class: "bhx-card" }, [
            h("div", { class: "bhx-between" }, [
              h("div", {}, [h("div", { class: "bhx-name" }, [(o.patients && o.patients.full_name) || "Patient"]), h("div", { class: "bhx-meta" }, [medsOf(o)]), h("div", { class: "bhx-time" }, [fmt(o.created_at)])]),
              h("span", { class: "bhx-chip " + (fulfilled ? "green" : "amber") }, [(o.status || "pending").toUpperCase()])
            ])
          ]);
          if (!fulfilled) card.appendChild(h("button", { class: "bhx-btn green sm", style: "margin-top:10px", onclick: function () { updater(o.id, { status: "fulfilled" }).then(reload); } }, ["Mark fulfilled"]));
          sec.appendChild(card);
        });
      });
    }
    reload();
  }
  function pharmacyDash(wrap) { orderDash(wrap, "Pharmacy orders", "💊", DB.pharmacyOrders, DB.updPharmacy, function (o) { return (o.prescriptions && o.prescriptions.medicines || []).map(function (m) { return m.name; }).join(", ") || "Medicines"; }); }
  function labDash(wrap) { orderDash(wrap, "Lab orders", "🧪", DB.labOrders, DB.updLab, function (o) { return (o.tests || []).map(function (t) { return t.name; }).join(", ") || "Tests"; }); }

  /* Send a red-alert SMS / voice call via the Supabase `notify-sms` edge function (Twilio). */
  function sendAlert(phone, message, mode, btn) {
    if (!phone) { alert("No phone number on file for this patient."); return; }
    var old = btn.getAttribute("data-label") || btn.textContent;
    btn.setAttribute("data-label", old);
    btn.disabled = true; btn.textContent = mode === "call" ? "Calling…" : "Sending…";
    function done(txt, errText) {
      btn.disabled = false; btn.textContent = txt;
      if (errText) alert((mode === "call" ? "Call" : "SMS") + " could not be sent:\n\n" + errText);
      setTimeout(function () { btn.textContent = old; }, 2600);
    }
    if (!(sb() && sb().functions)) { done("⚠️ Unavailable", "Backend not reachable."); return; }
    sb().functions.invoke("notify-sms", { body: { to: phone, message: message, mode: mode } }).then(function (r) {
      if (r.error) {
        var ctx = r.error.context;
        if (ctx && typeof ctx.json === "function") ctx.json().then(function (j) { done("⚠️ Failed", (j && j.error) || r.error.message); }, function () { done("⚠️ Failed", r.error.message); });
        else done("⚠️ Failed", r.error.message);
        return;
      }
      if (r.data && r.data.error) { done("⚠️ Failed", r.data.error); return; }
      done(mode === "call" ? "Called ✓" : "SMS sent ✓");
    }, function (e) { done("⚠️ Failed", (e && e.message) || String(e)); });
  }

  function bpoDash(wrap) {
    wrap.appendChild(h("div", { class: "bhx-h" }, ["Red alerts & referrals"]));
    var sec = h("div", {}); wrap.appendChild(sec);
    function reload() {
      clear(sec);
      DB.referrals().then(function (r) {
        var list = r.data || [];
        if (!list.length) { sec.appendChild(h("div", { class: "bhx-card" }, [h("div", { class: "bhx-empty" }, [h("span", { class: "e" }, ["✅"]), "No red alerts — all clear."])])); return; }
        list.forEach(function (rf) {
          var open = (rf.status || "open") === "open";
          var card = h("div", { class: "bhx-card" }, [
            h("div", { class: "bhx-between" }, [
              h("div", {}, [h("div", { class: "bhx-name" }, [(rf.patients && rf.patients.full_name) || "Patient"]), h("div", { class: "bhx-meta" }, [((rf.patients && rf.patients.phone) || "no phone") + " · " + ((rf.patients && (rf.patients.village || rf.patients.district)) || "—")]), h("div", { class: "bhx-time" }, [(rf.reason || "") + " · " + fmt(rf.created_at)])]),
              h("span", { class: "bhx-chip " + (open ? "red" : "green") }, [(rf.status || "open").toUpperCase()])
            ])
          ]);
          if (open) {
            var row = h("div", { style: "display:flex;gap:8px;margin-top:10px" });
            row.appendChild(h("button", { class: "bhx-btn sm", onclick: function () { DB.updReferral(rf.id, { status: "contacted" }).then(reload); } }, ["Mark contacted"]));
            row.appendChild(h("button", { class: "bhx-btn green sm", onclick: function () { DB.updReferral(rf.id, { status: "closed" }).then(reload); } }, ["Close"]));
            card.appendChild(row);
          }
          var phone = rf.patients && rf.patients.phone;
          var pname = (rf.patients && rf.patients.full_name) || "Patient";
          var alertMsg = "Bharat HIE alert: " + pname + " has a RED health flag and needs urgent medical follow-up. Please contact your nearest PHC / Ayushman Arogya Mandir, or call 108, immediately.";
          var arow = h("div", { style: "display:flex;gap:8px;margin-top:10px;flex-wrap:wrap" });
          var smsB = h("button", { class: "bhx-btn ghost sm" }, ["📩 Send SMS"]);
          var callB = h("button", { class: "bhx-btn ghost sm" }, ["📞 Call"]);
          smsB.addEventListener("click", function () { sendAlert(phone, alertMsg, "sms", smsB); });
          callB.addEventListener("click", function () { sendAlert(phone, alertMsg, "call", callB); });
          var bookB = h("button", { class: "bhx-btn green sm" }, ["📅 Book follow-up"]);
          bookB.addEventListener("click", function () {
            bookB.disabled = true; bookB.textContent = "Booking…";
            var tmr = new Date(Date.now() + 86400000); tmr.setHours(10, 0, 0, 0);
            var dist = rf.patients && rf.patients.district;
            DB.createAppointment({ patient_id: rf.patient_id, facility_name: (dist ? dist + " PHC / Ayushman Arogya Mandir" : "Nearest PHC / Ayushman Arogya Mandir"), kind: "follow_up", reason: "Red-alert follow-up", scheduled_at: tmr.toISOString(), status: "booked", booked_by: (state.profile && state.profile.id) || null })
              .then(function (r) { bookB.disabled = false; bookB.textContent = r.error ? "⚠️ Failed" : "Booked ✓"; setTimeout(function () { bookB.textContent = "📅 Book follow-up"; }, 2600); });
          });
          arow.appendChild(smsB); arow.appendChild(callB); arow.appendChild(bookB);
          card.appendChild(arow);
          card.appendChild(h("div", { class: "bhx-note" }, ["📩 SMS and 📞 voice call go out via Twilio to " + (phone || "the patient") + ". Live once the Twilio gateway is configured; otherwise you'll see a setup message."]));
          sec.appendChild(card);
        });
      });
    }
    reload();
  }

  function statsDash(wrap, rd) {
    wrap.appendChild(h("div", { class: "bhx-h" }, [rd.label + " dashboard"]));
    var tiles = h("div", { class: "bhx-tiles" }); wrap.appendChild(tiles);
    tiles.appendChild(h("div", { class: "bhx-spin" }, ["Loading live counts…"]));
    DB.stats().then(function (s) {
      clear(tiles);
      [["Patients", s.patients, "#0057B8"], ["Screenings", s.screenings, "#138808"], ["Red alerts", s.red, "#C1121F"], ["Referrals", s.referrals, "#B45309"], ["Consultations", s.consults, "#6D28D9"]].forEach(function (t) {
        tiles.appendChild(h("div", { class: "bhx-tile" }, [h("div", { class: "n", style: "color:" + t[2] }, [String(t[1])]), h("div", { class: "l" }, [t[0]])]));
      });
    });
    wrap.appendChild(h("div", { class: "bhx-note" }, ["Live counts across the Bharat HIE network."]));
  }

  /* ====================================================================
     GOVERNMENT — Panchayat → Country drill-down
     Country (India) → State → District → Taluka / Block → Gram Panchayat → Village
     ==================================================================== */
  var GEO_LEVELS = [
    { key: "state", child: "States" },
    { key: "district", child: "Districts" },
    { key: "taluka", child: "Talukas / Blocks" },
    { key: "panchayat", child: "Gram Panchayats" },
    { key: "village", child: "Villages" }
  ];

  function govDash(wrap, rd) {
    wrap.appendChild(h("div", { class: "bhx-h" }, ["National health monitor"]));
    var holder = h("div", {}); wrap.appendChild(holder);
    holder.appendChild(h("div", { class: "bhx-spin" }, ["Loading geography…"]));
    Promise.all([DB.geoPatients(), DB.geoScreenings()]).then(function (res) {
      var patients = res[0].data || [];
      var scr = (res[1].data || []).map(function (s) {
        var p = s.patients || {};
        return { risk: s.risk, state: p.state, district: p.district, taluka: p.taluka, panchayat: p.panchayat, village: p.village };
      });
      var path = {};      // selected geo filters, e.g. {state:"Maharashtra"}
      var filterTxt = "";

      function match(row, pth) { for (var k in pth) { if ((row[k] || "") !== pth[k]) return false; } return true; }
      function depth() { return Object.keys(path).length; }
      function totals(pth) {
        var t = { patients: 0, screenings: 0, red: 0, elevated: 0 };
        patients.forEach(function (p) { if (match(p, pth)) t.patients++; });
        scr.forEach(function (s) { if (match(s, pth)) { t.screenings++; if (s.risk === "red") t.red++; else if (s.risk === "elevated") t.elevated++; } });
        return t;
      }
      function summarize(pth, childKey) {
        var map = {};
        function ensure(v) { if (!map[v]) map[v] = { region: v, patients: 0, screenings: 0, red: 0, elevated: 0 }; return map[v]; }
        patients.forEach(function (p) { if (match(p, pth)) ensure(p[childKey] || "(unspecified)").patients++; });
        scr.forEach(function (s) { if (match(s, pth)) { var m = ensure(s[childKey] || "(unspecified)"); m.screenings++; if (s.risk === "red") m.red++; else if (s.risk === "elevated") m.elevated++; } });
        return Object.keys(map).map(function (k) { return map[k]; }).sort(function (a, b) { return b.red - a.red || b.patients - a.patients || String(a.region).localeCompare(String(b.region)); });
      }
      function drillTo(key, val) { if (val === "(unspecified)") return; path[key] = val; filterTxt = ""; renderLevel(); }
      function goUp(upto) { GEO_LEVELS.map(function (l) { return l.key; }).slice(upto).forEach(function (k) { delete path[k]; }); filterTxt = ""; renderLevel(); }

      function renderLevel() {
        clear(holder);
        var d = depth();

        // breadcrumb
        var crumbs = h("div", { class: "bhx-crumbs" });
        var trail = [{ label: "🇮🇳 India", upto: 0 }];
        GEO_LEVELS.slice(0, d).forEach(function (lvl, i) { trail.push({ label: path[lvl.key], upto: i + 1 }); });
        trail.forEach(function (c, i) {
          if (i > 0) crumbs.appendChild(h("span", { class: "sep" }, ["›"]));
          crumbs.appendChild(h("button", { class: "bhx-crumb" + (i === trail.length - 1 ? " on" : ""), onclick: function () { goUp(c.upto); } }, [c.label]));
        });
        holder.appendChild(crumbs);

        // overview tiles for current scope
        var scopeName = d === 0 ? "All India" : path[GEO_LEVELS[d - 1].key];
        var t = totals(path);
        holder.appendChild(h("div", { class: "bhx-sec" }, ["📍 " + scopeName + " — overview"]));
        var tiles = h("div", { class: "bhx-tiles" });
        [["Patients", t.patients, "#0057B8"], ["Screenings", t.screenings, "#138808"], ["Red alerts", t.red, "#C1121F"], ["Elevated", t.elevated, "#B45309"]].forEach(function (x) {
          tiles.appendChild(h("div", { class: "bhx-tile" }, [h("div", { class: "n", style: "color:" + x[1 + 1] }, [String(x[1])]), h("div", { class: "l" }, [x[0]])]));
        });
        holder.appendChild(tiles);

        // deepest level: list patients
        if (d >= GEO_LEVELS.length) {
          holder.appendChild(h("div", { class: "bhx-sec" }, ["🧑 Patients in " + path.village]));
          var pl = patients.filter(function (p) { return match(p, path); });
          if (!pl.length) holder.appendChild(h("div", { class: "bhx-card" }, [h("div", { class: "bhx-empty" }, ["No patients recorded here."])]));
          pl.forEach(function (p) {
            holder.appendChild(h("div", { class: "bhx-card" }, [
              h("div", { class: "bhx-name" }, [p.full_name]),
              h("div", { class: "bhx-meta" }, [(p.phone || "no phone") + " · " + [p.village, p.taluka, p.district, p.state].filter(Boolean).join(", ")])
            ]));
          });
          return;
        }

        // child regions list with drill-down
        var lvl = GEO_LEVELS[d];
        var rows = summarize(path, lvl.key);
        holder.appendChild(h("div", { class: "bhx-between" }, [
          h("div", { class: "bhx-sec", style: "margin:0" }, ["🗺️ " + lvl.child + " (" + rows.length + ")"]),
          t.red ? h("span", { class: "bhx-chip red" }, [t.red + " red alerts"]) : null
        ]));
        if (rows.length > 6) {
          var fin = h("input", { class: "bhx-input bhx-filter", placeholder: "Filter " + lvl.child.toLowerCase() + "…", value: filterTxt });
          fin.addEventListener("input", function () { filterTxt = fin.value; redrawList(); });
          holder.appendChild(fin);
        }
        var listHost = h("div", {}); holder.appendChild(listHost);
        redrawList();

        function redrawList() {
          clear(listHost);
          var shown = rows.filter(function (r) { return !filterTxt || String(r.region).toLowerCase().indexOf(filterTxt.toLowerCase()) >= 0; });
          if (!shown.length) { listHost.appendChild(h("div", { class: "bhx-card" }, [h("div", { class: "bhx-empty" }, ["No regions match."])])); return; }
          shown.forEach(function (r) {
            var pct = r.screenings ? Math.round(r.red / r.screenings * 100) : 0;
            listHost.appendChild(h("div", { class: "bhx-drill" + (r.region === "(unspecified)" ? " dim" : ""), onclick: function () { drillTo(lvl.key, r.region); } }, [
              h("div", { class: "bhx-drill-main" }, [
                h("div", { class: "bhx-name" }, [r.region]),
                h("div", { class: "bhx-meta" }, [r.patients + " patients · " + r.screenings + " screenings" + (r.screenings ? " · " + pct + "% red" : "")])
              ]),
              h("div", { class: "bhx-drill-right" }, [
                r.red ? h("span", { class: "bhx-chip red" }, [String(r.red)]) : h("span", { class: "bhx-chip green" }, ["0"]),
                h("span", { class: "bhx-arrow" }, ["›"])
              ])
            ]));
          });
        }
      }

      renderLevel();
    });
    wrap.appendChild(h("div", { class: "bhx-note" }, ["Tap any region to drill from India → State → District → Taluka → Gram Panchayat → Village. Counts are live from the HIE; regions are ranked by red alerts so hotspots surface first."]));
  }

  /* ====================================================================
     DISTRICT HMIS DASHBOARD (dist_hospital role)
     Health Management Information System — district-level indicators,
     NCD screening outcomes, block-wise breakdown, monthly trend.
     ==================================================================== */
  function monthKey(t) { var d = new Date(t); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2); }
  function monthLabel(k) { var p = k.split("-"); return new Date(p[0], p[1] - 1, 1).toLocaleDateString("en-IN", { month: "short", year: "2-digit" }); }

  function barRow(label, value, total, color) {
    var pct = total ? Math.round(value / total * 100) : 0;
    return h("div", { class: "bhx-barrow" }, [
      h("div", { class: "bhx-barrow-top" }, [h("span", {}, [label]), h("span", { class: "bhx-barrow-v" }, [value + " · " + pct + "%"])]),
      h("div", { class: "bhx-bar" }, [h("i", { style: "width:" + pct + "%;background:" + color })])
    ]);
  }

  function hmisDash(wrap, rd) {
    wrap.appendChild(h("div", { class: "bhx-h" }, ["District HMIS dashboard"]));
    var holder = h("div", {}); wrap.appendChild(holder);
    holder.appendChild(h("div", { class: "bhx-spin" }, ["Loading health indicators…"]));
    Promise.all([DB.geoPatients(), DB.hmisScreenings(), DB.hmisReferrals()]).then(function (res) {
      var patients = res[0].data || [];
      var scr = (res[1].data || []).map(function (s) { var p = s.patients || {}; return { risk: s.risk, bp_sys: s.bp_sys, bp_dia: s.bp_dia, blood_sugar: s.blood_sugar, spo2: s.spo2, created_at: s.created_at, district: p.district, taluka: p.taluka, panchayat: p.panchayat }; });
      var refs = (res[2].data || []).map(function (r) { return { status: r.status, district: (r.patients || {}).district }; });

      var districts = {};
      patients.forEach(function (p) { if (p.district) districts[p.district] = 1; });
      var dlist = Object.keys(districts).sort();
      var sel = (state.profile && state.profile.meta && state.profile.meta.district && districts[state.profile.meta.district]) ? state.profile.meta.district : (dlist[0] || "ALL");

      render();

      function inDist(row) { return sel === "ALL" ? true : (row.district || "") === sel; }

      function render() {
        clear(holder);
        var P = patients.filter(inDist), S = scr.filter(inDist), R = refs.filter(inDist);

        // district selector
        var selRow = h("div", { class: "bhx-selrow" }, [h("span", { class: "bhx-sellbl" }, ["District"])]);
        var dd = h("select", { class: "bhx-select" });
        dd.appendChild(h("option", { value: "ALL" }, ["All districts (network)"]));
        dlist.forEach(function (d) { var o = h("option", { value: d }, [d]); if (d === sel) o.setAttribute("selected", "selected"); dd.appendChild(o); });
        dd.value = sel;
        dd.addEventListener("change", function () { sel = dd.value; render(); });
        selRow.appendChild(dd);
        holder.appendChild(selRow);
        holder.appendChild(h("div", { class: "bhx-meta", style: "margin:-2px 0 10px" }, [(sel === "ALL" ? "Whole network" : sel + " district") + " · " + P.length + " registered · " + S.length + " screenings"]));

        // KPI tiles
        var red = S.filter(function (s) { return s.risk === "red"; }).length;
        var elev = S.filter(function (s) { return s.risk === "elevated"; }).length;
        var htn = S.filter(function (s) { return (s.bp_sys >= 140) || (s.bp_dia >= 90); }).length;
        var dia = S.filter(function (s) { return s.blood_sugar >= 200; }).length;
        var lowO2 = S.filter(function (s) { return s.spo2 && s.spo2 < 94; }).length;
        var openRef = R.filter(function (r) { return (r.status || "open") === "open"; }).length;
        var tiles = h("div", { class: "bhx-tiles" });
        [["Registered", P.length, "#0057B8"], ["Screenings", S.length, "#138808"], ["Red alerts", red, "#C1121F"], ["Open referrals", openRef, "#B45309"]].forEach(function (t) {
          tiles.appendChild(h("div", { class: "bhx-tile" }, [h("div", { class: "n", style: "color:" + t[2] }, [String(t[1])]), h("div", { class: "l" }, [t[0]])]));
        });
        holder.appendChild(tiles);

        // NCD screening outcomes
        holder.appendChild(h("div", { class: "bhx-sec" }, ["🫀 NCD screening outcomes"]));
        var ncd = h("div", { class: "bhx-card" });
        ncd.appendChild(barRow("Hypertension (BP ≥140/90)", htn, S.length, "#C1121F"));
        ncd.appendChild(barRow("Diabetes (sugar ≥200)", dia, S.length, "#B45309"));
        ncd.appendChild(barRow("Low SpO₂ (<94%)", lowO2, S.length, "#6D28D9"));
        holder.appendChild(ncd);

        // risk distribution
        holder.appendChild(h("div", { class: "bhx-sec" }, ["🚦 Risk distribution"]));
        var rc = h("div", { class: "bhx-card" });
        rc.appendChild(barRow("Red — urgent", red, S.length, "#C1121F"));
        rc.appendChild(barRow("Elevated", elev, S.length, "#B45309"));
        rc.appendChild(barRow("Normal", S.length - red - elev, S.length, "#138808"));
        holder.appendChild(rc);

        // block / taluka-wise breakdown
        holder.appendChild(h("div", { class: "bhx-sec" }, ["🏘️ Block / Taluka-wise"]));
        var byBlock = {};
        function ens(b) { if (!byBlock[b]) byBlock[b] = { block: b, patients: 0, screenings: 0, red: 0 }; return byBlock[b]; }
        P.forEach(function (p) { ens(p.taluka || "(unspecified)").patients++; });
        S.forEach(function (s) { var m = ens(s.taluka || "(unspecified)"); m.screenings++; if (s.risk === "red") m.red++; });
        var blocks = Object.keys(byBlock).map(function (k) { return byBlock[k]; }).sort(function (a, b) { return b.red - a.red || b.patients - a.patients; });
        if (!blocks.length) holder.appendChild(h("div", { class: "bhx-card" }, [h("div", { class: "bhx-empty" }, ["No block data yet."])]));
        else {
          var tbl = h("div", { class: "bhx-card", style: "padding:6px 0" });
          tbl.appendChild(h("div", { class: "bhx-trow bhx-thead" }, [h("span", { class: "c1" }, ["Block / Taluka"]), h("span", {}, ["Patients"]), h("span", {}, ["Screen"]), h("span", {}, ["Red"])]));
          blocks.forEach(function (b) {
            tbl.appendChild(h("div", { class: "bhx-trow" }, [
              h("span", { class: "c1" }, [b.block]),
              h("span", {}, [String(b.patients)]),
              h("span", {}, [String(b.screenings)]),
              h("span", {}, [b.red ? h("span", { class: "bhx-chip red" }, [String(b.red)]) : h("span", { class: "bhx-chip green" }, ["0"])])
            ]));
          });
          holder.appendChild(tbl);
        }

        // monthly screening trend
        holder.appendChild(h("div", { class: "bhx-sec" }, ["📈 Screening trend (monthly)"]));
        var byMon = {};
        S.forEach(function (s) { if (!s.created_at) return; var k = monthKey(s.created_at); if (!byMon[k]) byMon[k] = { total: 0, red: 0 }; byMon[k].total++; if (s.risk === "red") byMon[k].red++; });
        var mk = Object.keys(byMon).sort();
        if (mk.length >= 1) {
          var card = h("div", { class: "bhx-card" });
          card.appendChild(lineChart([
            { label: "Screenings", color: "#0057B8", pts: mk.map(function (k) { return { t: k + "-01", v: byMon[k].total }; }) },
            { label: "Red alerts", color: "#C1121F", pts: mk.map(function (k) { return { t: k + "-01", v: byMon[k].red }; }) }
          ], "per month"));
          holder.appendChild(card);
        } else holder.appendChild(h("div", { class: "bhx-card" }, [h("div", { class: "bhx-empty" }, ["Not enough data for a trend yet."])]));
      }
    });
    wrap.appendChild(h("div", { class: "bhx-note" }, ["District HMIS aggregates live screenings into NCD, risk and block-wise indicators — the kind of report a District Health Officer files. Pick a district above; data grows as PHCs register and screen."]));
  }

  /* ---------- small input helpers ---------- */
  function inp(parent, label, ph, type) { parent.appendChild(h("label", { class: "bhx-lbl" }, [label])); var el = h("input", { class: "bhx-input", placeholder: ph, type: type || "text" }); parent.appendChild(el); return el; }
  function mini(parent, label) { var box = h("div", {}); box.appendChild(h("div", { class: "bhx-mini-l" }, [label])); var el = h("input", { class: "bhx-input", placeholder: "—", inputmode: "numeric" }); box.appendChild(el); parent.appendChild(box); return el; }

  /* ====================================================================
     HEADER BUTTON WIRING (capture-phase, replaces old demo login)
     ==================================================================== */
  var MAP = { "log in": "login", "login": "login", "sign in": "login", "register": "register", "admin": "register" };
  document.addEventListener("click", function (e) {
    var el = e.target && e.target.closest ? e.target.closest("button, a") : null;
    if (!el) return;
    var t = (el.textContent || "").replace(/\s+/g, " ").trim().toLowerCase();
    if (!(t in MAP)) return;
    if (!el.closest("header, [role=\"banner\"], .topbar, .site-header, .appbar")) return;
    e.preventDefault(); e.stopImmediatePropagation(); e.stopPropagation();
    if (t === "admin") { try { location.hash = "#admin"; } catch (x) {} }
    if (!sb()) { alert("Loading… please try again in a moment."); return; }
    sb().auth.getSession().then(function (r) {
      if (r.data && r.data.session) { state.session = r.data.session; DB.profile(r.data.session.user.id).then(function (p) { state.profile = p.data || { role: "patient" }; renderDash(); }); }
      else openModal(MAP[t]);
    });
  }, true);

  window.BHX = { open: openModal, dash: renderDash, logout: logout };
})();
