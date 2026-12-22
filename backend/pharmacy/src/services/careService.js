/**
 * Care-loop module service (Arogya Mandir family plans, ASHA/ANM, PHC/AAM centres).
 * Backend equivalent of the portal's carenet.js. All DB access is parameterised.
 */
const db = require('../db');
const { notFound, forbidden, badRequest } = require('../lib/errors');

// ---- Families & members -----------------------------------------------------

const FAMILY_COLS = `id, head_name, mobile, village, district_id, state,
  owner_user_id, asha_user_id, survey, risk_flags, is_demo, created_at, updated_at`;

// Works with the db module or a transaction client (both expose .query).
async function familyWithDetails(familyId, q = db) {
  const fr = await q.query(`SELECT ${FAMILY_COLS} FROM care_families WHERE id=$1`, [familyId]);
  const family = fr.rows[0];
  if (!family) return null;
  family.members = (await q.query(
    `SELECT id, family_id, patient_id, name, sex, date_of_birth, relation, conditions
       FROM care_members WHERE family_id=$1 ORDER BY created_at`, [familyId])).rows;
  family.planItems = (await q.query(
    `SELECT id, member_id, family_id, code, title, category, due_date, status, done_at, done_note
       FROM care_plan_items WHERE family_id=$1 ORDER BY due_date NULLS LAST, created_at`, [familyId])).rows;
  return family;
}

/** The family a citizen owns (one per owner for the family-plan view), or null. */
async function getMyFamily(userId) {
  const row = await db.one(
    `SELECT id FROM care_families WHERE owner_user_id=$1 ORDER BY updated_at DESC LIMIT 1`, [userId]);
  return row ? familyWithDetails(row.id) : null;
}

async function getFamily(familyId) {
  const f = await familyWithDetails(familyId);
  if (!f) throw notFound('Family');
  return f;
}

/**
 * Create or replace the citizen's family plan with its members (members are replaced wholesale).
 * `members` is an array of { id?, name, sex, dateOfBirth, relation, conditions }.
 */
async function saveMyFamily({ userId, districtId = null, clientRef = null, data }) {
  const { headName, mobile, village = null, state = null, survey = {}, riskFlags = [], members = [] } = data;
  return db.tx(async (c) => {
    const existing = await c.query(`SELECT id FROM care_families WHERE owner_user_id=$1 LIMIT 1`, [userId]);
    let familyId;
    if (existing.rowCount) {
      familyId = existing.rows[0].id;
      await c.query(
        `UPDATE care_families SET head_name=$2, mobile=$3, village=$4, state=$5, district_id=$6,
                survey=$7, risk_flags=$8 WHERE id=$1`,
        [familyId, headName, mobile, village, state, districtId, JSON.stringify(survey), riskFlags]);
      // Replace members (plan items cascade-delete with their members).
      await c.query(`DELETE FROM care_members WHERE family_id=$1`, [familyId]);
    } else {
      const ins = await c.query(
        `INSERT INTO care_families (head_name, mobile, village, state, district_id, owner_user_id, survey, risk_flags, client_ref)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
        [headName, mobile, village, state, districtId, userId, JSON.stringify(survey), riskFlags, clientRef]);
      familyId = ins.rows[0].id;
    }
    for (const m of members) {
      await c.query(
        `INSERT INTO care_members (family_id, name, sex, date_of_birth, relation, conditions)
         VALUES ($1,$2,$3,$4,$5,$6)`,
        [familyId, m.name, m.sex || null, m.dateOfBirth || null, m.relation || null, JSON.stringify(m.conditions || {})]);
    }
    return familyWithDetails(familyId, c);
  });
}

/**
 * Upsert plan items for members of a family the caller owns.
 * `items`: array of { memberId, code, title, category?, dueDate?, status? }.
 */
async function savePlanItems({ userId, items }) {
  if (!items.length) return { saved: 0 };
  return db.tx(async (c) => {
    // Every referenced member must belong to a family owned by this user.
    const memberIds = [...new Set(items.map((i) => i.memberId))];
    const owned = await c.query(
      `SELECT m.id, m.family_id FROM care_members m
         JOIN care_families f ON f.id=m.family_id
        WHERE m.id = ANY($1::uuid[]) AND f.owner_user_id=$2`, [memberIds, userId]);
    const famByMember = new Map(owned.rows.map((r) => [r.id, r.family_id]));
    if (famByMember.size !== memberIds.length) throw forbidden('A plan item refers to a member you do not own');
    let saved = 0;
    for (const i of items) {
      await c.query(
        `INSERT INTO care_plan_items (member_id, family_id, code, title, category, due_date, status)
         VALUES ($1,$2,$3,$4,$5,$6,COALESCE($7,'due'))
         ON CONFLICT (member_id, code) DO UPDATE
           SET title=EXCLUDED.title, category=EXCLUDED.category, due_date=EXCLUDED.due_date,
               -- never downgrade a completed item back to pending
               status=CASE WHEN care_plan_items.status='done' THEN 'done' ELSE EXCLUDED.status END`,
        [i.memberId, famByMember.get(i.memberId), i.code, i.title, i.category || null, i.dueDate || null, i.status || null]);
      saved += 1;
    }
    return { saved };
  });
}

/** Mark a plan item done. Allowed for the owning citizen or the household's ASHA. */
async function markPlanItemDone({ user, itemId, note = null }) {
  const item = await db.one(
    `SELECT pi.id, f.owner_user_id, f.asha_user_id
       FROM care_plan_items pi JOIN care_families f ON f.id=pi.family_id
      WHERE pi.id=$1`, [itemId]);
  if (!item) throw notFound('Plan item');
  const allowed = user.id === item.owner_user_id || user.id === item.asha_user_id
    || ['officer', 'aam'].includes(user.role);
  if (!allowed) throw forbidden();
  return db.one(
    `UPDATE care_plan_items SET status='done', done_at=now(), done_by=$2, done_note=$3
      WHERE id=$1 RETURNING id, status, done_at, done_note`, [itemId, user.id, note]);
}

// ---- Centres & OPD tokens ----------------------------------------------------

async function listCentres({ districtId = null, q = null }) {
  return db.many(
    `SELECT id, name, centre_type, district_id, village, address, phone, schedule, is_demo
       FROM aam_centres
      WHERE is_active AND ($1::int IS NULL OR district_id=$1)
        AND ($2::text IS NULL OR name ILIKE '%'||$2||'%' OR village ILIKE '%'||$2||'%')
      ORDER BY name LIMIT 100`, [districtId, q]);
}

async function registerCentre({ user, clientRef = null, data }) {
  const { name, centreType = 'AAM', districtId = user.districtId || null, village = null, address = null, phone = null, schedule = {} } = data;
  return db.one(
    `INSERT INTO aam_centres (name, centre_type, district_id, village, address, phone, registered_by, schedule, client_ref)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
     RETURNING id, name, centre_type, district_id, village, address, phone, schedule`,
    [name, centreType, districtId, village, address, phone, user.id, JSON.stringify(schedule), clientRef]);
}

async function assertCentreStaff(user, centreId, q = db) {
  const centre = await q.one(`SELECT id, registered_by FROM aam_centres WHERE id=$1`, [centreId]);
  if (!centre) throw notFound('Centre');
  if (centre.registered_by !== user.id && !['officer'].includes(user.role)) {
    throw forbidden('Only this centre’s staff can manage its queue');
  }
  return centre;
}

/** Issue the next OPD token for a centre today. Serialised per centre to avoid duplicate numbers. */
async function takeOpdToken({ user, centreId, data }) {
  const { familyId = null, memberId = null, patientName = null, mobile = null, reason = null, isUrgent = false, referralId = null, clientRef = null } = data;
  return db.tx(async (c) => {
    await c.query(`SELECT pg_advisory_xact_lock(hashtext($1::text))`, [centreId]);
    const exists = await c.query(`SELECT id FROM aam_centres WHERE id=$1 AND is_active`, [centreId]);
    if (!exists.rowCount) throw notFound('Centre');
    const next = await c.query(
      `SELECT COALESCE(MAX(token_no),0)+1 AS n FROM aam_opd_tokens WHERE centre_id=$1 AND token_date=CURRENT_DATE`, [centreId]);
    const tokenNo = next.rows[0].n;
    const row = await c.query(
      `INSERT INTO aam_opd_tokens (centre_id, token_no, family_id, member_id, patient_name, mobile, reason, is_urgent, referral_id, created_by, client_ref)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       RETURNING id, centre_id, token_date, token_no, status, is_urgent, patient_name, reason`,
      [centreId, tokenNo, familyId, memberId, patientName, mobile, reason, isUrgent, referralId, user.id, clientRef]);
    const token = row.rows[0];
    token.position = await queuePosition(centreId, token, c);
    return token;
  });
}

/** How many waiting tokens are ahead of this one (urgent first, then token number). */
async function queuePosition(centreId, token, q = db) {
  const r = await q.query(
    `SELECT COUNT(*)::int AS ahead FROM aam_opd_tokens
      WHERE centre_id=$1 AND token_date=$2 AND status='WAITING'
        AND ( (is_urgent AND NOT $3) OR (is_urgent = $3 AND token_no < $4) )`,
    [centreId, token.token_date, token.is_urgent, token.token_no]);
  return r.rows[0].ahead + 1;
}

async function getCentreQueue({ user, centreId, date = null }) {
  await assertCentreStaff(user, centreId);
  const tokens = await db.many(
    `SELECT t.id, t.token_date, t.token_no, t.patient_name, t.mobile, t.reason, t.is_urgent, t.status,
            t.referral_id, t.created_at, m.name AS member_name
       FROM aam_opd_tokens t LEFT JOIN care_members m ON m.id=t.member_id
      WHERE t.centre_id=$1 AND t.token_date=COALESCE($2::date, CURRENT_DATE)
      ORDER BY (t.status='WAITING') DESC, t.is_urgent DESC, t.token_no`, [centreId, date]);
  const counts = await db.one(
    `SELECT COUNT(*) FILTER (WHERE status='WAITING') AS waiting,
            COUNT(*) FILTER (WHERE status='DONE') AS done,
            COUNT(*) FILTER (WHERE is_urgent AND status='WAITING') AS urgent_waiting
       FROM aam_opd_tokens WHERE centre_id=$1 AND token_date=COALESCE($2::date, CURRENT_DATE)`, [centreId, date]);
  return { tokens, counts };
}

async function updateTokenStatus({ user, tokenId, status }) {
  const token = await db.one(
    `SELECT t.id, t.centre_id, c.registered_by FROM aam_opd_tokens t JOIN aam_centres c ON c.id=t.centre_id WHERE t.id=$1`, [tokenId]);
  if (!token) throw notFound('Token');
  if (token.registered_by !== user.id && user.role !== 'officer') throw forbidden('Only this centre’s staff can update tokens');
  return db.one(`UPDATE aam_opd_tokens SET status=$2 WHERE id=$1 RETURNING id, status`, [tokenId, status]);
}

// ---- ASHA / ANM --------------------------------------------------------------

/** Households assigned to this ASHA, with their open visit requests. */
async function ashaHouseholds({ ashaUserId }) {
  const families = await db.many(
    `SELECT id, head_name, mobile, village, district_id, survey, risk_flags, is_demo, updated_at
       FROM care_families WHERE asha_user_id=$1 ORDER BY head_name`, [ashaUserId]);
  const requests = await db.many(
    `SELECT vr.id, vr.family_id, vr.reason, vr.status, vr.created_at, f.head_name, f.mobile
       FROM care_visit_requests vr JOIN care_families f ON f.id=vr.family_id
      WHERE vr.asha_user_id=$1 AND vr.status IN ('OPEN','SCHEDULED') ORDER BY vr.created_at`, [ashaUserId]);
  return { families, requests };
}

/** Claim an existing family into this ASHA's household register. */
async function claimHousehold({ ashaUserId, familyId }) {
  const f = await db.one(`SELECT id, asha_user_id FROM care_families WHERE id=$1`, [familyId]);
  if (!f) throw notFound('Family');
  if (f.asha_user_id && f.asha_user_id !== ashaUserId) throw forbidden('This household is assigned to another ASHA');
  return db.one(`UPDATE care_families SET asha_user_id=$2 WHERE id=$1 RETURNING id, asha_user_id`, [familyId, ashaUserId]);
}

/** Due list: overdue/due plan items across the ASHA's households, open requests, pending referrals. */
async function ashaDueList({ ashaUserId }) {
  const due = await db.many(
    `SELECT pi.id, pi.code, pi.title, pi.category, pi.due_date, pi.status,
            m.id AS member_id, m.name AS member_name, f.id AS family_id, f.head_name, f.mobile, f.village
       FROM care_plan_items pi
       JOIN care_members m ON m.id=pi.member_id
       JOIN care_families f ON f.id=pi.family_id
      WHERE f.asha_user_id=$1 AND pi.status IN ('overdue','due')
      ORDER BY (pi.status='overdue') DESC, pi.due_date NULLS LAST LIMIT 500`, [ashaUserId]);
  const requests = await db.many(
    `SELECT vr.id, vr.family_id, vr.reason, vr.status, vr.created_at, f.head_name, f.mobile, f.village
       FROM care_visit_requests vr JOIN care_families f ON f.id=vr.family_id
      WHERE vr.asha_user_id=$1 AND vr.status='OPEN' ORDER BY vr.created_at`, [ashaUserId]);
  const referrals = await db.many(
    `SELECT id, ref_number, family_id, member_id, urgency, status, outcome, closed_at, created_at
       FROM care_referrals WHERE from_user_id=$1 ORDER BY created_at DESC LIMIT 100`, [ashaUserId]);
  return { due, requests, referrals };
}

/**
 * Record an ASHA/ANM visit. If the danger-sign check advises an URGENT referral and a
 * centre is given, a referral + an urgent OPD token are created in the same transaction.
 */
async function recordVisit({ user, data }) {
  const { familyId = null, memberId = null, visitDate = null, purpose = null,
    dangerSigns = [], findings = {}, referralAdvice = 'NONE', notes = null, centreId = null, clientRef = null } = data;
  return db.tx(async (c) => {
    if (familyId) {
      const fam = await c.query(`SELECT asha_user_id FROM care_families WHERE id=$1`, [familyId]);
      if (!fam.rowCount) throw notFound('Family');
      if (fam.rows[0].asha_user_id && fam.rows[0].asha_user_id !== user.id) throw forbidden('This household is assigned to another ASHA');
      if (!fam.rows[0].asha_user_id) await c.query(`UPDATE care_families SET asha_user_id=$2 WHERE id=$1`, [familyId, user.id]);
    }
    const v = await c.query(
      `INSERT INTO asha_visits (asha_user_id, family_id, member_id, visit_date, purpose, danger_signs, findings, referral_advice, notes, client_ref)
       VALUES ($1,$2,$3,COALESCE($4::date,CURRENT_DATE),$5,$6,$7,$8,$9,$10)
       RETURNING id, visit_date, referral_advice`,
      [user.id, familyId, memberId, visitDate, purpose, dangerSigns, JSON.stringify(findings), referralAdvice, notes, clientRef]);
    const visit = v.rows[0];
    let referral = null;
    if (referralAdvice !== 'NONE' && centreId) {
      referral = await createReferralTx(c, {
        user, familyId, memberId, centreId, visitId: visit.id,
        reason: purpose || 'ASHA referral', urgency: referralAdvice === 'URGENT' ? 'URGENT' : 'NORMAL',
      });
    }
    return { visit, referral };
  });
}

// ---- Referrals ---------------------------------------------------------------

/** Internal: create a referral and a matching OPD token inside an existing transaction. */
async function createReferralTx(c, { user, familyId = null, memberId = null, centreId, visitId = null, reason = null, urgency = 'NORMAL' }) {
  const centre = await c.query(`SELECT id FROM aam_centres WHERE id=$1 AND is_active`, [centreId]);
  if (!centre.rowCount) throw notFound('Centre');
  const seq = await c.query(`SELECT 'REF-'||nextval('care_ref_number_seq') AS n`);
  const refNumber = seq.rows[0].n;
  const ref = await c.query(
    `INSERT INTO care_referrals (ref_number, family_id, member_id, centre_id, from_user_id, from_role, visit_id, reason, urgency)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
     RETURNING id, ref_number, centre_id, urgency, status, created_at`,
    [refNumber, familyId, memberId, centreId, user.id, user.role, visitId, reason, urgency]);
  const referral = ref.rows[0];
  // Place an OPD token so the referral shows up in the centre queue (urgent first).
  await c.query(`SELECT pg_advisory_xact_lock(hashtext($1::text))`, [centreId]);
  const next = await c.query(
    `SELECT COALESCE(MAX(token_no),0)+1 AS n FROM aam_opd_tokens WHERE centre_id=$1 AND token_date=CURRENT_DATE`, [centreId]);
  await c.query(
    `INSERT INTO aam_opd_tokens (centre_id, token_no, family_id, member_id, reason, is_urgent, referral_id, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [centreId, next.rows[0].n, familyId, memberId, reason, urgency === 'URGENT', referral.id, user.id]);
  return referral;
}

async function createReferral({ user, data }) {
  const { familyId = null, memberId = null, centreId, reason = null, urgency = 'NORMAL' } = data;
  return db.tx((c) => createReferralTx(c, { user, familyId, memberId, centreId, reason, urgency }));
}

async function listReferrals({ user, centreId = null, status = null }) {
  // Centre staff see referrals into their centre; ASHA see the ones they raised.
  return db.many(
    `SELECT r.id, r.ref_number, r.family_id, r.member_id, r.centre_id, r.urgency, r.status, r.reason,
            r.outcome, r.closed_at, r.created_at, f.head_name, f.mobile, m.name AS member_name, ce.name AS centre_name
       FROM care_referrals r
       LEFT JOIN care_families f ON f.id=r.family_id
       LEFT JOIN care_members m ON m.id=r.member_id
       LEFT JOIN aam_centres ce ON ce.id=r.centre_id
      WHERE ($1::uuid IS NULL OR r.centre_id=$1)
        AND ($2::text IS NULL OR r.status=$2)
        AND ( r.from_user_id=$3 OR ce.registered_by=$3 OR $4='officer' )
      ORDER BY (r.status='PENDING') DESC, r.urgency='URGENT' DESC, r.created_at DESC LIMIT 200`,
    [centreId, status, user.id, user.role]);
}

async function closeReferral({ user, referralId, outcome }) {
  const ref = await db.one(
    `SELECT r.id, r.centre_id, c.registered_by FROM care_referrals r JOIN aam_centres c ON c.id=r.centre_id WHERE r.id=$1`, [referralId]);
  if (!ref) throw notFound('Referral');
  if (ref.registered_by !== user.id && user.role !== 'officer') throw forbidden('Only the receiving centre can close this referral');
  return db.one(
    `UPDATE care_referrals SET status='CLOSED', outcome=$2, closed_by=$3, closed_at=now()
      WHERE id=$1 RETURNING id, status, outcome, closed_at`, [referralId, outcome, user.id]);
}

// ---- Visit requests (citizen -> ASHA) ---------------------------------------

async function requestVisit({ user, familyId, reason = null, clientRef = null }) {
  const fam = await db.one(`SELECT id, owner_user_id, asha_user_id FROM care_families WHERE id=$1`, [familyId]);
  if (!fam) throw notFound('Family');
  if (fam.owner_user_id !== user.id && user.role !== 'officer') throw forbidden('You can only request a visit for your own family');
  return db.one(
    `INSERT INTO care_visit_requests (family_id, asha_user_id, requested_by, reason, client_ref)
     VALUES ($1,$2,$3,$4,$5) RETURNING id, family_id, status, reason, created_at`,
    [familyId, fam.asha_user_id, user.id, reason, clientRef]);
}

async function updateVisitRequest({ user, requestId, status }) {
  const vr = await db.one(
    `SELECT vr.id, vr.asha_user_id FROM care_visit_requests vr WHERE vr.id=$1`, [requestId]);
  if (!vr) throw notFound('Visit request');
  if (vr.asha_user_id !== user.id && user.role !== 'officer') throw forbidden();
  return db.one(`UPDATE care_visit_requests SET status=$2 WHERE id=$1 RETURNING id, status`, [requestId, status]);
}

module.exports = {
  getMyFamily, getFamily, saveMyFamily, savePlanItems, markPlanItemDone,
  listCentres, registerCentre, takeOpdToken, getCentreQueue, updateTokenStatus,
  ashaHouseholds, claimHousehold, ashaDueList, recordVisit,
  createReferral, listReferrals, closeReferral,
  requestVisit, updateVisitRequest,
};
