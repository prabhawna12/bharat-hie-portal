(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.NGOCore = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var ROLES = {
    PLATFORM_ADMIN: "Platform administrator",
    NGO_ADMIN: "NGO coordinator",
    FIELD_WORKER: "Field worker",
    REFERRAL_PARTNER: "Referral partner"
  };
  var CASE_STATUS = ["Submitted", "Triaged", "Assigned", "Visit Scheduled", "In Progress", "Referred", "Follow-up Due", "Resolved", "Unable to Reach", "Withdrawn"];
  var URGENCY = ["Routine", "Priority", "Urgent"];
  var NEEDS = ["Primary care", "Maternal and child health", "Mental wellbeing", "Nutrition", "Screening", "Medicine access", "Disability support", "Social support", "Other"];
  var OUTCOMES = ["Completed", "Referred", "Unable to Reach", "Follow-up Required"];

  function error(message, code) { var e = new Error(message); e.code = code || "VALIDATION"; return e; }
  function fail(message, code) { throw error(message, code); }
  function clean(v) { return String(v == null ? "" : v).trim(); }
  function required(input, field, label, max) {
    var value = clean(input[field]);
    if (!value) fail(label + " is required.");
    if (value.length > (max || 160) || /[<>\x00-\x1f]/.test(value)) fail(label + " contains invalid characters or is too long.");
    return value;
  }
  function optional(input, field, label, max) {
    var value = clean(input[field]);
    if (value.length > (max || 300) || /[<>\x00-\x1f]/.test(value)) fail(label + " contains invalid characters or is too long.");
    return value;
  }
  function phone(input) {
    var value = required(input, "phone", "Contact phone", 20);
    if (!/^\+?[0-9][0-9 ()-]{6,18}$/.test(value)) fail("Contact phone must contain a valid phone number.");
    return value;
  }
  function oneOf(value, values, label) { value = clean(value); if (values.indexOf(value) < 0) fail("Choose a valid " + label + "."); return value; }
  function validDate(value, label) {
    value = clean(value);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || isNaN(Date.parse(value + "T00:00:00Z")) || new Date(value + "T00:00:00Z").toISOString().slice(0, 10) !== value) fail(label + " must be a valid date (YYYY-MM-DD).");
    return value;
  }
  function clone(value) { return JSON.parse(JSON.stringify(value)); }
  function newState() {
    return { schema: 1, sequence: { org: 0, program: 0, referral: 0, event: 0 }, organizations: [], programs: [], referrals: [], events: [], audit: [], version: 0 };
  }
  function id(db, key, prefix) { db.sequence[key] = (db.sequence[key] || 0) + 1; return prefix + String(db.sequence[key]).padStart(5, "0"); }
  function requireRole(actor, roles) { if (!actor || roles.indexOf(actor.role) < 0) fail("You do not have permission to perform this action.", "FORBIDDEN"); }
  function organization(db, orgId) { return db.organizations.find(function (x) { return x.id === orgId; }) || null; }
  function ownOrg(actor, orgId) { return actor.role === "NGO_ADMIN" && actor.orgId === orgId; }
  function verifiedOrg(db, orgId) {
    var org = organization(db, orgId);
    if (!org || org.status !== "Verified") fail("This organization must be verified before it can manage services.", "INVALID_STATE");
    return org;
  }
  function event(db, item, actor, action, detail, now) {
    item.history = item.history || [];
    item.history.push({ at: now, by: actor.id, action: action, detail: detail || "" });
  }

  function registerOrganization(db, actor, input, now) {
    requireRole(actor, ["NGO_ADMIN"]);
    if (actor.orgId) fail("This account already belongs to an organization.", "CONFLICT");
    var name = required(input, "name", "Organization name", 120);
    var regNo = required(input, "registrationNo", "Registration number", 50);
    if (db.organizations.some(function (o) { return o.registrationNo.toLowerCase() === regNo.toLowerCase(); })) fail("An organization with this registration number already exists.", "CONFLICT");
    var email = required(input, "email", "Email", 254).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail("Enter a valid email address.");
    var org = {
      id: id(db, "org", "NGO-"), name: name, registrationNo: regNo,
      state: required(input, "state", "State", 80), district: required(input, "district", "District", 80),
      focus: required(input, "focus", "Service focus", 180), contactName: required(input, "contactName", "Coordinator name", 100),
      phone: phone(input), email: email, status: "Pending Review",
      submittedAt: now, reviewedAt: null, reviewedBy: null, reviewNote: "", createdBy: actor.id
    };
    db.organizations.push(org);
    actor.orgId = org.id;
    return clone(org);
  }

  function updateOrganization(db, actor, input, now) {
    requireRole(actor, ["NGO_ADMIN"]);
    var org = organization(db, actor.orgId);
    if (!org || org.status !== "Rejected") fail("Only a rejected organization profile can be corrected and resubmitted.", "INVALID_STATE");
    var regNo = required(input, "registrationNo", "Registration number", 50);
    if (db.organizations.some(function (item) { return item.id !== org.id && item.registrationNo.toLowerCase() === regNo.toLowerCase(); })) fail("An organization with this registration number already exists.", "CONFLICT");
    var email = required(input, "email", "Email", 254).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail("Enter a valid email address.");
    org.name = required(input, "name", "Organization name", 120);
    org.registrationNo = regNo;
    org.state = required(input, "state", "State", 80);
    org.district = required(input, "district", "District", 80);
    org.focus = required(input, "focus", "Service focus", 180);
    org.contactName = required(input, "contactName", "Coordinator name", 100);
    org.phone = phone(input);
    org.email = email;
    org.status = "Pending Review";
    org.submittedAt = now;
    org.reviewedAt = null;
    org.reviewedBy = null;
    org.reviewNote = "";
    return clone(org);
  }

  function apply(db, actor, action, input, options) {
    input = input || {};
    options = options || {};
    var now = options.now || new Date().toISOString();
    if (!db || !Array.isArray(db.organizations)) fail("The NGO workspace data is unavailable.", "STORAGE");

    if (action === "updateOrganization") return updateOrganization(db, actor, input, now);
    if (action === "reviewOrganization") {
      requireRole(actor, ["PLATFORM_ADMIN"]);
      var org = organization(db, required(input, "orgId", "Organization"));
      if (!org || org.status !== "Pending Review") fail("Only organizations awaiting review can be decided.", "INVALID_STATE");
      var decision = oneOf(input.decision, ["Verify", "Reject"], "decision");
      var reviewNote = optional(input, "note", "Review note", 300);
      if (decision === "Reject" && !reviewNote) fail("Add a reason before rejecting an organization.");
      org.status = decision === "Verify" ? "Verified" : "Rejected";
      org.reviewedAt = now; org.reviewedBy = actor.id;
      org.reviewNote = reviewNote;
      return clone(org);
    }

    if (action === "createProgram") {
      requireRole(actor, ["NGO_ADMIN"]);
      var pOrg = verifiedOrg(db, actor.orgId);
      var startDate = validDate(input.startDate, "Start date"), endDate = validDate(input.endDate, "End date");
      if (endDate < startDate) fail("End date must be on or after the start date.");
      var program = { id: id(db, "program", "PRG-"), orgId: pOrg.id, title: required(input, "title", "Program name", 120), service: oneOf(input.service, NEEDS, "service area"), district: required(input, "district", "District", 80), startDate: startDate, endDate: endDate, status: "Planned", createdAt: now, createdBy: actor.id, history: [] };
      db.programs.push(program); event(db, program, actor, "Created", "", now); return clone(program);
    }
    if (action === "setProgramStatus") {
      requireRole(actor, ["NGO_ADMIN"]);
      var prog = db.programs.find(function (x) { return x.id === input.programId && ownOrg(actor, x.orgId); });
      if (!prog) fail("Program not found.", "NOT_FOUND");
      var next = oneOf(input.status, ["Active", "Paused", "Completed"], "program status");
      if (prog.status === "Completed") fail("A completed program cannot be reopened.", "INVALID_STATE");
      prog.status = next; event(db, prog, actor, "Status changed", next, now); return clone(prog);
    }

    if (action === "createReferral") {
      requireRole(actor, ["NGO_ADMIN", "REFERRAL_PARTNER"]);
      var targetId = actor.role === "NGO_ADMIN" ? actor.orgId : required(input, "orgId", "Receiving organization");
      var target = verifiedOrg(db, targetId);
      if (input.consent !== true && input.consent !== "true" && input.consent !== "on") fail("Confirm that the person agreed to this referral.");
      var personRef = required(input, "personRef", "Internal reference (do not enter a full name)", 40);
      if (!/^(?=.*\d)[A-Za-z0-9][A-Za-z0-9._/-]{2,39}$/.test(personRef)) fail("Use a coded reference containing at least one digit, with no spaces or personal identifiers.");
      var referral = {
        id: id(db, "referral", "REF-"), orgId: target.id, createdBy: actor.id,
        source: actor.role === "REFERRAL_PARTNER" ? required(input, "source", "Referring facility", 120) : "NGO intake",
        personRef: personRef,
        district: required(input, "district", "District", 80), need: oneOf(input.need, NEEDS, "support need"),
        urgency: oneOf(input.urgency || "Routine", URGENCY, "urgency"), consent: true,
        status: "Submitted", assigneeId: "", assigneeName: "", visitDate: "", visitWindow: "",
        outcome: "", outcomeNote: "", referralFacility: "", followUpDate: "", createdAt: now, history: []
      };
      db.referrals.push(referral); event(db, referral, actor, "Submitted", "", now); return clone(referral);
    }

    if (action === "createEvent") {
      requireRole(actor, ["NGO_ADMIN"]);
      var eOrg = verifiedOrg(db, actor.orgId);
      var eventDate = validDate(input.date, "Event date");
      if (eventDate < now.slice(0, 10)) fail("Event date cannot be in the past.");
      var outreach = { id: id(db, "event", "OUT-"), orgId: eOrg.id, title: required(input, "title", "Outreach event", 120), venue: required(input, "venue", "Venue", 140), district: required(input, "district", "District", 80), date: eventDate, lead: required(input, "lead", "Event lead", 100), status: "Planned", attendees: 0, referralsMade: 0, reportNote: "", createdAt: now, createdBy: actor.id, history: [] };
      db.events.push(outreach); event(db, outreach, actor, "Planned", "", now); return clone(outreach);
    }
    if (action === "updateEvent") {
      requireRole(actor, ["NGO_ADMIN"]);
      var outreachEvent = db.events.find(function (x) { return x.id === input.eventId && ownOrg(actor, x.orgId); });
      if (!outreachEvent) fail("Outreach event not found.", "NOT_FOUND");
      var status = oneOf(input.status, ["Ongoing", "Completed", "Cancelled"], "event status");
      if (outreachEvent.status === "Completed" || outreachEvent.status === "Cancelled") fail("A closed outreach event cannot be changed.", "INVALID_STATE");
      if (status === "Ongoing" && outreachEvent.status !== "Planned") fail("Only a planned event can be started.", "INVALID_STATE");
      if (status === "Completed" && outreachEvent.status !== "Ongoing") fail("Start the event before submitting its report.", "INVALID_STATE");
      if (status === "Completed") {
        var attendees = Number(input.attendees), referralsMade = Number(input.referralsMade);
        if (!Number.isInteger(attendees) || attendees < 0 || attendees > 10000 || !Number.isInteger(referralsMade) || referralsMade < 0 || referralsMade > attendees) fail("Enter valid attendance and referral counts; referrals cannot exceed attendance.");
        outreachEvent.attendees = attendees; outreachEvent.referralsMade = referralsMade;
        outreachEvent.reportNote = optional(input, "reportNote", "Event report", 300);
      }
      outreachEvent.status = status; event(db, outreachEvent, actor, status, "", now); return clone(outreachEvent);
    }

    var referral = db.referrals.find(function (x) { return x.id === input.referralId; });
    if (!referral) fail("Referral not found.", "NOT_FOUND");
    if (actor.role === "NGO_ADMIN" && !ownOrg(actor, referral.orgId)) fail("Referral not found.", "NOT_FOUND");
    if (actor.role === "FIELD_WORKER" && referral.assigneeId !== actor.id) fail("Referral not found.", "NOT_FOUND");
    if (actor.role === "REFERRAL_PARTNER" && referral.createdBy !== actor.id) fail("Referral not found.", "NOT_FOUND");

    if (action === "triageReferral") {
      requireRole(actor, ["NGO_ADMIN"]);
      if (referral.status !== "Submitted") fail("Only submitted referrals can be triaged.", "INVALID_STATE");
      referral.urgency = oneOf(input.urgency, URGENCY, "urgency");
      referral.status = "Triaged"; event(db, referral, actor, "Triaged", referral.urgency, now); return clone(referral);
    }
    if (action === "assignReferral") {
      requireRole(actor, ["NGO_ADMIN"]);
      if (referral.status !== "Triaged") fail("Triage the referral before assigning it.", "INVALID_STATE");
      var worker = (options.users || []).find(function (u) { return u.username === clean(input.username).toLowerCase() && u.org_id === referral.orgId && u.role === "FIELD_WORKER" && u.active; });
      if (!worker) fail("Choose an active field-worker account in this organization.");
      referral.assigneeId = worker.id; referral.assigneeName = worker.name; referral.status = "Assigned";
      event(db, referral, actor, "Assigned", worker.name, now); return clone(referral);
    }
    if (action === "scheduleVisit") {
      requireRole(actor, ["NGO_ADMIN", "FIELD_WORKER"]);
      if (referral.status !== "Assigned" && referral.status !== "Follow-up Due") fail("Only assigned or follow-up referrals can be scheduled.", "INVALID_STATE");
      var visitDate = validDate(input.visitDate, "Visit date");
      if (visitDate < now.slice(0, 10)) fail("Visit date cannot be in the past.");
      if (actor.role === "FIELD_WORKER" && referral.assigneeId !== actor.id) fail("Referral not found.", "NOT_FOUND");
      referral.visitDate = visitDate; referral.visitWindow = required(input, "visitWindow", "Visit time window", 50);
      referral.status = "Visit Scheduled"; event(db, referral, actor, "Visit scheduled", visitDate + " · " + referral.visitWindow, now); return clone(referral);
    }
    if (action === "recordVisit") {
      requireRole(actor, ["NGO_ADMIN", "FIELD_WORKER"]);
      if (referral.status !== "Visit Scheduled" && referral.status !== "In Progress") fail("Schedule the visit before recording its outcome.", "INVALID_STATE");
      if (actor.role === "FIELD_WORKER" && referral.assigneeId !== actor.id) fail("Referral not found.", "NOT_FOUND");
      var outcome = oneOf(input.outcome, OUTCOMES, "visit outcome");
      var note = optional(input, "outcomeNote", "Outcome note", 300);
      referral.outcome = outcome; referral.outcomeNote = note;
      if (outcome === "Referred") {
        referral.referralFacility = required(input, "referralFacility", "Referral destination", 120);
        referral.status = "Referred";
      } else if (outcome === "Follow-up Required") {
        var followUpDate = validDate(input.followUpDate, "Follow-up date");
        if (followUpDate < now.slice(0, 10)) fail("Follow-up date cannot be in the past.");
        referral.followUpDate = followUpDate;
        referral.status = "Follow-up Due";
      } else referral.status = outcome === "Completed" ? "Resolved" : "Unable to Reach";
      event(db, referral, actor, outcome, note, now); return clone(referral);
    }
    if (action === "resolveFollowUp") {
      requireRole(actor, ["NGO_ADMIN", "FIELD_WORKER"]);
      if (referral.status !== "Referred" && referral.status !== "Follow-up Due") fail("This referral has no pending follow-up.", "INVALID_STATE");
      if (actor.role === "FIELD_WORKER" && referral.assigneeId !== actor.id) fail("Referral not found.", "NOT_FOUND");
      var resolution = oneOf(input.resolution, ["Resolved", "Follow-up Required", "Unable to Reach"], "follow-up result");
      referral.status = resolution;
      if (resolution === "Follow-up Required") {
        var nextFollowUp = validDate(input.followUpDate, "Next follow-up date");
        if (nextFollowUp < now.slice(0, 10)) fail("Follow-up date cannot be in the past.");
        referral.followUpDate = nextFollowUp;
      }
      event(db, referral, actor, "Follow-up recorded", resolution, now); return clone(referral);
    }
    if (action === "withdrawReferral") {
      requireRole(actor, ["NGO_ADMIN", "REFERRAL_PARTNER"]);
      if (actor.role === "REFERRAL_PARTNER" && referral.createdBy !== actor.id) fail("Referral not found.", "NOT_FOUND");
      if (["Resolved", "Withdrawn", "Unable to Reach"].indexOf(referral.status) >= 0) fail("This referral is already closed.", "INVALID_STATE");
      referral.status = "Withdrawn"; event(db, referral, actor, "Withdrawn", optional(input, "reason", "Reason", 200), now); return clone(referral);
    }

    fail("Unknown NGO workflow action.", "NOT_FOUND");
  }

  function projectFor(db, actor) {
    var isAdmin = actor && actor.role === "PLATFORM_ADMIN";
    var orgId = actor && actor.orgId;
    var data = {
      organizations: db.organizations.filter(function (o) { return isAdmin || o.id === orgId || o.status === "Verified"; }),
      programs: db.programs.filter(function (p) { return isAdmin || ((actor && (actor.role === "NGO_ADMIN" || actor.role === "FIELD_WORKER")) && p.orgId === orgId); }),
      referrals: db.referrals.filter(function (r) {
        if (isAdmin || (actor && actor.role === "NGO_ADMIN" && r.orgId === orgId)) return true;
        if (actor && actor.role === "FIELD_WORKER") return r.assigneeId === actor.id;
        if (actor && actor.role === "REFERRAL_PARTNER") return r.createdBy === actor.id;
        return false;
      }),
      events: db.events.filter(function (e) { return isAdmin || ((actor && (actor.role === "NGO_ADMIN" || actor.role === "FIELD_WORKER")) && e.orgId === orgId); }),
      audit: isAdmin ? db.audit.slice(-200) : []
    };
    if (!actor || actor.role === "FIELD_WORKER") data.organizations = data.organizations.map(function (o) { return { id: o.id, name: o.name, state: o.state, district: o.district, status: o.status }; });
    else if (actor.role === "NGO_ADMIN" || actor.role === "REFERRAL_PARTNER") data.organizations = data.organizations.map(function (o) {
      return o.id === orgId && actor.role === "NGO_ADMIN" ? o : { id: o.id, name: o.name, state: o.state, district: o.district, focus: o.focus, status: o.status };
    });
    return { version: db.version, data: clone(data) };
  }

  return {
    ROLES: ROLES, CASE_STATUS: CASE_STATUS, URGENCY: URGENCY, NEEDS: NEEDS, OUTCOMES: OUTCOMES,
    newState: newState, registerOrganization: registerOrganization, apply: apply, projectFor: projectFor,
    util: { validDate: validDate }
  };
});
