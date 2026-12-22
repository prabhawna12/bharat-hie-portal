(function (root) {
  "use strict";
  var C = root.NGOCore;
  if (!C) throw new Error("NGOCore must load before NGOUI");

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function options(values, selected) {
    return values.map(function (value) {
      var label = Array.isArray(value) ? value[1] : value;
      var key = Array.isArray(value) ? value[0] : value;
      return '<option value="' + esc(key) + '"' + (String(key) === String(selected) ? " selected" : "") + ">" + esc(label) + "</option>";
    }).join("");
  }
  function field(label, name, input, required) {
    return '<label class="field"><span>' + esc(label) + (required ? ' <b aria-hidden="true">*</b>' : "") + "</span>" + input + "</label>";
  }
  function text(name, label, type, required, attrs, value) {
    return field(label, name, '<input name="' + name + '" type="' + (type || "text") + '"' + (required ? " required" : "") + (attrs ? " " + attrs : "") + (value == null ? "" : ' value="' + esc(value) + '"') + ">", required);
  }
  function select(name, label, values, required, selected) {
    return field(label, name, '<select name="' + name + '"' + (required ? " required" : "") + ">" + options(values, selected) + "</select>", required);
  }
  function textarea(name, label, attrs) {
    return field(label, name, '<textarea name="' + name + '" ' + (attrs || "") + "></textarea>", false);
  }
  function form(op, body, submit, hidden) {
    return '<form data-op="' + esc(op) + '">' + (hidden || "") + '<div class="form-grid">' + body + '</div><div class="form-actions"><button class="button primary" type="submit">' + esc(submit) + '</button><span class="form-error" role="alert"></span></div></form>';
  }
  function pill(status) {
    var tone = /verified|active|resolved|completed/i.test(status) ? "good" : /urgent|rejected|unable|cancelled/i.test(status) ? "bad" : /pending|triaged|follow-up|scheduled|planned/i.test(status) ? "warn" : "neutral";
    return '<span class="pill ' + tone + '">' + esc(status) + "</span>";
  }
  function card(title, body, extra) { return '<section class="card ' + (extra || "") + '"><h2>' + title + "</h2>" + body + "</section>"; }
  function none(textValue) { return '<p class="empty">' + esc(textValue) + "</p>"; }

  function mount(config) {
    var rootEl = config.root, api = config.api, user = config.user, data = config.state.data;
    var current = "dashboard", busy = false, alertText = "";
    var tabs = [
      ["dashboard", "Overview"],
      ["organization", "Organization"],
      ["programs", "Programs"],
      ["referrals", "Referrals"],
      ["outreach", "Outreach events"],
      ["reports", "Reports"],
      ["audit", "Audit log"]
    ].filter(function (tab) {
      if (tab[0] === "audit") return user.role === "PLATFORM_ADMIN";
      if (user.role === "FIELD_WORKER") return ["dashboard", "programs", "referrals", "outreach", "reports"].indexOf(tab[0]) >= 0;
      if (user.role === "REFERRAL_PARTNER") return ["dashboard", "referrals", "reports"].indexOf(tab[0]) >= 0;
      return true;
    });
    function ownOrganization() { return data.organizations.find(function (org) { return org.id === user.orgId; }) || null; }
    function verified() { var org = ownOrganization(); return !!org && org.status === "Verified"; }
    function update(response) {
      if (response.state) data = response.state.data;
      if (response.data) data = response.data;
      render();
    }
    function topbar() {
      return '<header class="topbar"><a class="brand" href="#" data-action="home" aria-label="NGO Outreach home"><span class="brand-mark">N</span><span><b>NGO Outreach</b><small>Bharat HIE · Field services</small></span></a><div class="user"><span><b>' + esc(user.name) + "</b><small>" + esc(C.ROLES[user.role] || user.role) + "</small></span><button class=\"button quiet\" type=\"button\" data-action=\"logout\">Sign out</button></div></header>";
    }
    function nav() {
      return '<nav class="tabs" aria-label="Workspace sections">' + tabs.map(function (tab) {
        return '<button type="button" class="' + (current === tab[0] ? "selected" : "") + '" data-tab="' + tab[0] + '">' + tab[1] + "</button>";
      }).join("") + "</nav>";
    }
    function verifiedNotice() {
      if (user.role !== "NGO_ADMIN") return "";
      return verified() ? "" : '<div class="notice warning"><b>Organization verification is required.</b> Submit your organization profile and wait for platform review before creating programs, referrals or outreach events.</div>';
    }
    function dashboard() {
      var open = data.referrals.filter(function (r) { return ["Resolved", "Unable to Reach", "Withdrawn"].indexOf(r.status) < 0; });
      var urgent = open.filter(function (r) { return r.urgency === "Urgent"; });
      var upcoming = data.events.filter(function (e) { return e.status === "Planned" || e.status === "Ongoing"; });
      var kpis = [
        [open.length, "Open referrals", "blue"],
        [urgent.length, "Urgent follow-ups", urgent.length ? "red" : "green"],
        [data.programs.filter(function (p) { return p.status === "Active"; }).length, "Active programs", "green"],
        [upcoming.length, "Upcoming outreach", "amber"]
      ];
      return '<div class="page-heading"><div><p class="eyebrow">FIELD SERVICES · WORKSPACE</p><h1>Good day, ' + esc(user.name.split(" ")[0]) + "</h1><p>Coordinate community outreach, referrals and home visits in one place.</p></div></div>" +
        verifiedNotice() + '<div class="kpis">' + kpis.map(function (k) { return '<div class="kpi ' + k[2] + '"><b>' + k[0] + "</b><span>" + k[1] + "</span></div>"; }).join("") + "</div>" +
        card("Referral work queue", open.length ? '<div class="list">' + open.slice(0, 5).map(referralCard).join("") + "</div>" : none("No open referrals in your view.")) +
        card("Next outreach events", upcoming.length ? '<div class="list">' + upcoming.slice(0, 4).map(eventRow).join("") + "</div>" : none("No planned outreach events."));
    }
    function organizationPage() {
      if (user.role === "PLATFORM_ADMIN") {
        var pending = data.organizations.filter(function (o) { return o.status === "Pending Review"; });
        return '<div class="page-heading"><div><p class="eyebrow">PLATFORM OVERSIGHT</p><h1>Organization verification</h1><p>Review registrations before an organization can manage outreach or receive referrals.</p></div></div>' +
          card("Awaiting review · " + pending.length, pending.length ? '<div class="list">' + pending.map(function (o) {
            return '<article class="record"><div class="record-head"><div><h3>' + esc(o.name) + '</h3><p>' + esc(o.id) + " · " + esc(o.registrationNo) + "</p></div>" + pill(o.status) + '</div><p><b>Service focus:</b> ' + esc(o.focus) + "</p><p>" + esc(o.district) + ", " + esc(o.state) + " · " + esc(o.contactName) + " · " + esc(o.phone) + " · " + esc(o.email) + '</p><div class="inline-actions"><form data-op="reviewOrganization"><input type="hidden" name="orgId" value="' + esc(o.id) + '"><input type="hidden" name="decision" value="Verify"><button class="button primary" type="submit">Verify organization</button></form><form data-op="reviewOrganization"><input type="hidden" name="orgId" value="' + esc(o.id) + '"><input type="hidden" name="decision" value="Reject"><input name="note" aria-label="Reason for rejection" placeholder="Reason (required)" required maxlength="300"><button class="button danger" type="submit">Reject</button></form></div></article>';
          }).join("") + "</div>" : none("No registrations are waiting for review.")) +
          card("Registered organizations", '<div class="list">' + data.organizations.map(function (o) { return '<div class="record-head compact"><div><b>' + esc(o.name) + "</b><small>" + esc(o.district) + ", " + esc(o.state) + "</small></div>" + pill(o.status) + "</div>"; }).join("") + "</div>");
      }
      var org = ownOrganization();
      if (!org) return '<div class="page-heading"><div><p class="eyebrow">ONBOARDING</p><h1>Register your organization</h1><p>Submit your organization details. Platform review is required before service delivery begins.</p></div></div>' +
        card("Organization profile", form("registerOrganization",
          text("name", "Legal organization name", "text", true, 'maxlength="120"') +
          text("registrationNo", "Registration / trust number", "text", true, 'maxlength="50"') +
          text("state", "State", "text", true, 'maxlength="80"') +
          text("district", "District", "text", true, 'maxlength="80"') +
          text("focus", "Community service focus", "text", true, 'maxlength="180"') +
          text("contactName", "Coordinator name", "text", true, 'maxlength="100"') +
          text("phone", "Contact phone", "tel", true, 'maxlength="20"') +
          text("email", "Organization email", "email", true, 'maxlength="254"'), "Submit for verification"));
      if (org.status === "Rejected")
        return '<div class="page-heading"><div><p class="eyebrow">ORGANIZATION PROFILE</p><h1>Update and resubmit</h1><p>' + esc(org.id) + " · Your registration needs changes before it can be verified.</p></div>" + pill(org.status) + "</div>" +
          '<div class="notice warning"><b>Review note:</b> ' + esc(org.reviewNote || "Please correct the organization information and resubmit.") + "</div>" +
          card("Correct organization details", form("updateOrganization",
            text("name", "Legal organization name", "text", true, 'maxlength="120"', org.name) +
            text("registrationNo", "Registration / trust number", "text", true, 'maxlength="50"', org.registrationNo) +
            text("state", "State", "text", true, 'maxlength="80"', org.state) +
            text("district", "District", "text", true, 'maxlength="80"', org.district) +
            text("focus", "Community service focus", "text", true, 'maxlength="180"', org.focus) +
            text("contactName", "Coordinator name", "text", true, 'maxlength="100"', org.contactName) +
            text("phone", "Contact phone", "tel", true, 'maxlength="20"', org.phone) +
            text("email", "Organization email", "email", true, 'maxlength="254"', org.email), "Resubmit for verification"));
      return '<div class="page-heading"><div><p class="eyebrow">ORGANIZATION PROFILE</p><h1>' + esc(org.name) + "</h1><p>" + esc(org.id) + " · Registration " + esc(org.registrationNo) + "</p></div>" + pill(org.status) + "</div>" +
        card("Organization details", '<dl class="details"><dt>Service focus</dt><dd>' + esc(org.focus) + "</dd><dt>Location</dt><dd>" + esc(org.district) + ", " + esc(org.state) + "</dd><dt>Coordinator</dt><dd>" + esc(org.contactName) + " · " + esc(org.phone) + " · " + esc(org.email) + "</dd><dt>Submitted</dt><dd>" + esc(new Date(org.submittedAt).toLocaleDateString()) + "</dd></dl>" +
          (org.reviewNote ? '<p class="notice">' + esc(org.reviewNote) + "</p>" : ""));
    }
    function programsPage() {
      var rows = data.programs.map(function (p) {
        var controls = user.role === "NGO_ADMIN" && p.status !== "Completed" ?
          '<form class="status-form" data-op="setProgramStatus"><input type="hidden" name="programId" value="' + esc(p.id) + '">' + select("status", "Program status", ["Active", "Paused", "Completed"], true, p.status) + '<button class="button small" type="submit">Update</button></form>' : "";
        return '<article class="record"><div class="record-head"><div><h3>' + esc(p.title) + '</h3><p>' + esc(p.id) + " · " + esc(p.service) + "</p></div>" + pill(p.status) + "</div><p>" + esc(p.district) + " · " + esc(p.startDate) + " to " + esc(p.endDate) + "</p>" + controls + "</article>";
      });
      return '<div class="page-heading"><div><p class="eyebrow">SERVICE DELIVERY</p><h1>Programs</h1><p>Track approved community services and their delivery period.</p></div></div>' +
        (user.role === "NGO_ADMIN" && verified() ? card("Create a program", form("createProgram",
          text("title", "Program name", "text", true, 'maxlength="120"') +
          select("service", "Service area", C.NEEDS, true) +
          text("district", "District", "text", true, 'maxlength="80"') +
          text("startDate", "Start date", "date", true) +
          text("endDate", "End date", "date", true), "Add program")) : "") +
        card("Your programs · " + rows.length, rows.length ? '<div class="list">' + rows.join("") + "</div>" : none("No programs are recorded for this organization."));
    }
    function referralCard(r) {
      var org = data.organizations.find(function (o) { return o.id === r.orgId; });
      return '<article class="record"><div class="record-head"><div><h3>' + esc(r.id) + " · " + esc(r.need) + '</h3><p>' + esc(r.personRef) + " · " + esc(r.district) + (user.role === "PLATFORM_ADMIN" ? " · " + esc(org ? org.name : "") : "") + "</p></div>" + pill(r.status) + '</div><div class="meta"><span class="' + (r.urgency === "Urgent" ? "urgent" : "") + '">' + esc(r.urgency) + "</span><span>From " + esc(r.source) + "</span>" + (r.assigneeName ? "<span>Assigned to " + esc(r.assigneeName) + "</span>" : "") + (r.visitDate ? "<span>Visit " + esc(r.visitDate) + " · " + esc(r.visitWindow) + "</span>" : "") + "</div>" + referralActions(r) + "</article>";
    }
    function referralActions(r) {
      var hidden = '<input type="hidden" name="referralId" value="' + esc(r.id) + '">';
      if (user.role === "NGO_ADMIN" && r.status === "Submitted")
        return form("triageReferral", hidden + select("urgency", "Triage priority", C.URGENCY, true, r.urgency), "Triage referral");
      if (user.role === "NGO_ADMIN" && r.status === "Triaged")
        return form("assignReferral", hidden + text("username", "Field worker username", "text", true, 'maxlength="40"'), "Assign");
      if ((user.role === "NGO_ADMIN" || user.role === "FIELD_WORKER") && (r.status === "Assigned" || r.status === "Follow-up Due"))
        return form("scheduleVisit", hidden + text("visitDate", "Visit date", "date", true) + text("visitWindow", "Time window", "text", true, 'placeholder="e.g. 10:00–12:00" maxlength="50"'), "Schedule home visit");
      if ((user.role === "NGO_ADMIN" || user.role === "FIELD_WORKER") && r.status === "Visit Scheduled")
        return form("recordVisit", hidden + select("outcome", "Visit outcome", C.OUTCOMES, true) + text("referralFacility", "Referral destination (if referred)", "text", false, 'maxlength="120"') + text("followUpDate", "Follow-up date (if needed)", "date", false) + textarea("outcomeNote", "Brief service note (no diagnosis)", 'maxlength="300" rows="2"'), "Record visit outcome");
      if ((user.role === "NGO_ADMIN" || user.role === "FIELD_WORKER") && ["Referred", "Follow-up Due"].indexOf(r.status) >= 0)
        return form("resolveFollowUp", hidden + select("resolution", "Follow-up result", ["Resolved", "Follow-up Required", "Unable to Reach"], true) + text("followUpDate", "Next follow-up date", "date", false), "Save follow-up");
      if ((user.role === "NGO_ADMIN" || user.role === "REFERRAL_PARTNER") && ["Resolved", "Withdrawn", "Unable to Reach"].indexOf(r.status) < 0)
        return form("withdrawReferral", hidden + text("reason", "Reason for withdrawal", "text", false, 'maxlength="200"'), "Withdraw referral");
      return "";
    }
    function referralsPage() {
      var isPartner = user.role === "REFERRAL_PARTNER";
      var formHtml = isPartner || (user.role === "NGO_ADMIN" && verified()) ?
        card("Submit a consented referral", '<p class="hint">Use a non-identifying internal reference. Do not enter names, diagnoses, ABHA numbers, phone numbers or clinical records.</p>' + form("createReferral",
          (isPartner ? select("orgId", "Receiving verified NGO", data.organizations.filter(function (o) { return o.status === "Verified"; }).map(function (o) { return [o.id, o.name + " · " + o.district]; }), true) + text("source", "Referring facility / partner", "text", true, 'maxlength="120"') : "") +
          text("personRef", "Internal reference", "text", true, 'maxlength="40" placeholder="e.g. PHC-WAG-104"') +
          text("district", "District", "text", true, 'maxlength="80"') +
          select("need", "Support need", C.NEEDS, true) +
          select("urgency", "Initial urgency", C.URGENCY, true, "Routine") +
          field("Consent", "consent", '<span class="check"><input name="consent" type="checkbox" value="true" required> Person agreed to this referral</span>', true), "Submit referral")) : "";
      return '<div class="page-heading"><div><p class="eyebrow">INTAKE → TRIAGE → FIELD VISIT → FOLLOW-UP</p><h1>Referrals & home visits</h1><p>Track each referral from consented intake through a recorded service outcome.</p></div></div>' + formHtml +
        card("Referral work queue · " + data.referrals.length, data.referrals.length ? '<div class="list">' + data.referrals.slice().sort(function (a, b) { return b.createdAt.localeCompare(a.createdAt); }).map(referralCard).join("") + "</div>" : none("No referrals are visible to this account."));
    }
    function eventRow(e) {
      return '<div class="record-head compact"><div><b>' + esc(e.title) + "</b><small>" + esc(e.date) + " · " + esc(e.venue) + " · " + esc(e.district) + "</small></div>" + pill(e.status) + "</div>";
    }
    function outreachPage() {
      var rows = data.events.map(function (e) {
        var action = "";
        if (user.role === "NGO_ADMIN" && e.status === "Planned")
          action = form("updateEvent", '<input type="hidden" name="eventId" value="' + esc(e.id) + '"><input type="hidden" name="status" value="Ongoing">', "Start event");
        if (user.role === "NGO_ADMIN" && e.status === "Ongoing")
          action = form("updateEvent", '<input type="hidden" name="eventId" value="' + esc(e.id) + '"><input type="hidden" name="status" value="Completed">' + text("attendees", "People reached", "number", true, 'min="0" max="10000"') + text("referralsMade", "Referrals made", "number", true, 'min="0" max="10000"') + textarea("reportNote", "Short outcome summary (no personal health data)", 'maxlength="300" rows="2"'), "Submit event report");
        if (user.role === "NGO_ADMIN" && (e.status === "Planned" || e.status === "Ongoing"))
          action += form("updateEvent", '<input type="hidden" name="eventId" value="' + esc(e.id) + '"><input type="hidden" name="status" value="Cancelled">', "Cancel event");
        return '<article class="record">' + eventRow(e) + (e.status === "Completed" ? '<p class="meta">' + e.attendees + " people reached · " + e.referralsMade + " referrals made</p>" + (e.reportNote ? "<p>" + esc(e.reportNote) + "</p>" : "") : "") + action + "</article>";
      });
      return '<div class="page-heading"><div><p class="eyebrow">COMMUNITY OUTREACH</p><h1>Outreach events</h1><p>Plan a camp, start the activity and record aggregate reach and referrals.</p></div></div>' +
        (user.role === "NGO_ADMIN" && verified() ? card("Plan an outreach event", form("createEvent",
          text("title", "Event name", "text", true, 'maxlength="120"') +
          text("venue", "Venue", "text", true, 'maxlength="140"') +
          text("district", "District", "text", true, 'maxlength="80"') +
          text("date", "Date", "date", true) +
          text("lead", "Event lead", "text", true, 'maxlength="100"'), "Create event")) : "") +
        card("Events · " + rows.length, rows.length ? '<div class="list">' + rows.join("") + "</div>" : none("No outreach events are available."));
    }
    function reportsPage() {
      var closed = data.referrals.filter(function (r) { return ["Resolved", "Unable to Reach", "Withdrawn"].indexOf(r.status) >= 0; });
      var active = data.programs.filter(function (p) { return p.status === "Active"; });
      var completed = data.events.filter(function (e) { return e.status === "Completed"; });
      var reached = completed.reduce(function (sum, e) { return sum + e.attendees; }, 0);
      var referred = completed.reduce(function (sum, e) { return sum + e.referralsMade; }, 0);
      return '<div class="page-heading"><div><p class="eyebrow">SERVICE MONITORING</p><h1>Reports</h1><p>Aggregated activity from the records available to your role. No patient-level health data is included.</p></div><button class="button" type="button" data-action="export">Download CSV</button></div>' +
        '<div class="kpis"><div class="kpi blue"><b>' + data.referrals.length + '</b><span>Referrals received</span></div><div class="kpi green"><b>' + closed.length + '</b><span>Referrals closed</span></div><div class="kpi amber"><b>' + reached + '</b><span>People reached at events</span></div><div class="kpi blue"><b>' + referred + '</b><span>Event-based referrals</span></div></div>' +
        card("Program status", active.length ? '<div class="list">' + active.map(function (p) { return '<div class="record-head compact"><div><b>' + esc(p.title) + "</b><small>" + esc(p.district) + " · " + esc(p.service) + "</small></div>" + pill(p.status) + "</div>"; }).join("") + "</div>" : none("No active programs in your view.")) +
        card("Completed outreach", completed.length ? '<div class="list">' + completed.map(function (e) { return '<div class="record-head compact"><div><b>' + esc(e.title) + "</b><small>" + esc(e.date) + " · " + esc(e.district) + "</small></div><span>" + e.attendees + " reached · " + e.referralsMade + " referred</span></div>"; }).join("") + "</div>" : none("No completed outreach reports."));
    }
    function auditPage() {
      return '<div class="page-heading"><div><p class="eyebrow">PLATFORM OVERSIGHT</p><h1>Audit log</h1><p>Append-only event history. Integrity verification is performed by the server.</p></div><button class="button" type="button" data-action="verify-audit">Verify integrity</button></div>' +
        card("Recent activity", data.audit.length ? '<div class="list">' + data.audit.slice().reverse().map(function (a) {
          return '<div class="record-head compact"><div><b>' + esc(a.action) + " · " + esc(a.target) + "</b><small>" + esc(new Date(a.at).toLocaleString()) + " · " + esc(a.actor) + "</small></div><code>" + esc(a.hash.slice(0, 12)) + "</code></div>";
        }).join("") + "</div>" : none("No audit events recorded."));
    }
    function content() {
      return ({ dashboard: dashboard, organization: organizationPage, programs: programsPage, referrals: referralsPage, outreach: outreachPage, reports: reportsPage, audit: auditPage })[current]();
    }
    function render() {
      if (!tabs.some(function (tab) { return tab[0] === current; })) current = "dashboard";
      rootEl.innerHTML = topbar() + '<div class="workspace">' + nav() + '<main class="content" id="main-content"><div class="toast" role="status">' + esc(alertText) + "</div>" + content() + '</main><footer>Use a coded reference only. Keep beneficiary identity and clinical records in the authorized health system.</footer></div>';
      rootEl.querySelectorAll("form[data-op]").forEach(function (formEl) {
        formEl.addEventListener("submit", function (event) { submit(event, formEl); });
      });
      rootEl.querySelectorAll("[data-tab]").forEach(function (button) {
        button.addEventListener("click", function () { current = button.getAttribute("data-tab"); alertText = ""; render(); });
      });
      rootEl.querySelectorAll("[data-action]").forEach(function (button) {
        button.addEventListener("click", function () { action(button.getAttribute("data-action")); });
      });
    }
    function submit(event, formEl) {
      event.preventDefault();
      if (busy) return;
      var op = formEl.getAttribute("data-op"), body = {};
      new FormData(formEl).forEach(function (value, key) { body[key] = value; });
      var errorEl = formEl.querySelector(".form-error");
      if (errorEl) errorEl.textContent = "";
      busy = true;
      api.post("/api/ops/" + encodeURIComponent(op), body).then(function (response) {
        alertText = "Saved successfully.";
        update(response);
      }).catch(function (error) {
        if (error.status === 401) {
          showLogin(rootEl, api, "Your session ended. Sign in again.", "login");
          return;
        }
        alertText = error.message;
        render();
      }).finally(function () { busy = false; });
    }
    function action(name) {
      if (name === "home") { current = "dashboard"; render(); return; }
      if (name === "logout") { api.post("/api/logout", {}).catch(function () {}).finally(config.onLogout); return; }
      if (name === "export") {
        var rows = [["ID", "District", "Need", "Urgency", "Status", "Assignee", "Created"]];
        data.referrals.forEach(function (r) { rows.push([r.id, r.district, r.need, r.urgency, r.status, r.assigneeName || "", r.createdAt]); });
        var csv = rows.map(function (row) { return row.map(function (v) {
          var value = String(v);
          if (/^[=+\-@\t\r]/.test(value)) value = "'" + value;
          return '"' + value.replace(/"/g, '""') + '"';
        }).join(","); }).join("\r\n");
        var link = document.createElement("a");
        link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
        link.download = "ngo-referral-report.csv"; link.click(); URL.revokeObjectURL(link.href); return;
      }
      if (name === "verify-audit") {
        api.get("/api/audit/verify").then(function (result) {
          alertText = result.intact ? "Audit chain intact · " + result.entries + " entries." : "Audit chain integrity check failed.";
          render();
        }).catch(function (error) { alertText = error.message; render(); });
      }
    }
    render();
  }
  root.NGOUI = { mount: mount, showLogin: showLogin };

  function showLogin(rootEl, api, errorMessage, mode) {
    var register = mode === "register";
    rootEl.innerHTML = '<div class="login-layout"><section class="login-card"><div class="login-brand"><span class="brand-mark">N</span><div><b>Bharat HIE</b><small>NGO Outreach workspace</small></div></div><p class="eyebrow">COMMUNITY HEALTH · FIELD SERVICES</p><h1>' + (register ? "Register your NGO" : "Welcome back") + '</h1><p class="login-copy">' + (register ? "Submit your organization for verification. Service operations unlock after platform review." : "Sign in to coordinate referrals, home visits and outreach events.") + "</p>" +
      (errorMessage ? '<p class="notice error" role="alert">' + esc(errorMessage) + "</p>" : "") +
      '<form id="auth-form"><div class="form-grid">' +
      (register ? text("name", "Legal organization name", "text", true, 'maxlength="120"') + text("registrationNo", "Registration / trust number", "text", true, 'maxlength="50"') + text("state", "State", "text", true, 'maxlength="80"') + text("district", "District", "text", true, 'maxlength="80"') + text("focus", "Service focus", "text", true, 'maxlength="180"') + text("contactName", "Coordinator name", "text", true, 'maxlength="100"') + text("phone", "Contact phone", "tel", true, 'maxlength="20"') + text("email", "Organization email", "email", true, 'maxlength="254"') : "") +
      text("username", "Username", "text", true, 'autocomplete="username" maxlength="40"') + text("password", "Password", "password", true, 'autocomplete="' + (register ? "new-password" : "current-password") + '" maxlength="200"') +
      "</div>" + (register ? '<p class="hint">The coordinator account password must be at least 12 characters.</p>' : "") + '<div class="form-actions"><button class="button primary" type="submit">' + (register ? "Submit registration" : "Sign in") + '</button><span class="form-error" role="alert"></span></div></form><button type="button" class="text-button" id="auth-toggle">' + (register ? "Already registered? Sign in" : "Register a new NGO") + '</button><p class="security-note">Do not enter patient names, diagnoses, ABHA IDs or clinical records in this workspace.</p></section></div>';
    var formEl = rootEl.querySelector("#auth-form");
    formEl.addEventListener("submit", function (event) {
      event.preventDefault();
      var body = {};
      new FormData(formEl).forEach(function (value, key) { body[key] = value; });
      var errorEl = formEl.querySelector(".form-error");
      var button = formEl.querySelector("button[type=submit]");
      button.disabled = true; button.textContent = "Please wait…";
      api.post(register ? "/api/register" : "/api/login", body).then(function (result) {
        api.csrf = result.csrf;
        return api.get("/api/state").then(function (state) { mount({ root: rootEl, api: api, user: result.user, state: state, onLogout: function () { location.reload(); } }); });
      }).catch(function (error) { showLogin(rootEl, api, error.message, mode); });
    });
    rootEl.querySelector("#auth-toggle").addEventListener("click", function () { showLogin(rootEl, api, "", register ? "login" : "register"); });
  }
})(typeof self !== "undefined" ? self : this);
