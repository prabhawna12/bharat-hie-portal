/**
 * rxnet module service: e-Consultation (teleconsultation) + pathology labs.
 * e-prescriptions reuse the shared prescriptions/prescription_items tables.
 */
const db = require('../db');
const config = require('../config');
const { nextNumber } = require('./orderService');
const { notFound, forbidden, conflict, badRequest } = require('../lib/errors');

// ============================ Consultations =================================

const CONSULT_COLS = `c.id, c.consult_number, c.patient_id, c.doctor_id, c.centre_id, c.mode, c.location,
  c.doctor_type, c.symptoms, c.severity, c.language, c.slot_time, c.status, c.triage, c.complaints,
  c.findings, c.diagnosis, c.advice, c.follow_up_date, c.referral, c.prescription_id, c.cancel_reason,
  c.district_id, c.completed_at, c.created_at, c.updated_at`;

async function bookConsultation({ user, clientRef = null, data }) {
  const { mode = 'VIDEO', location = 'HOME', doctorType = null, symptoms = {}, severity = null,
    language = null, slotTime = null, triage = null, centreId = null } = data;
  return db.tx(async (c) => {
    if (clientRef) {
      const dup = (await c.query('SELECT id, consult_number FROM consultations WHERE client_ref=$1', [clientRef])).rows[0];
      if (dup) return { ...dup, duplicate: true };
    }
    const number = await nextNumber(c, 'consult_number_seq', 'CON');
    const row = (await c.query(
      `INSERT INTO consultations (consult_number, patient_id, centre_id, mode, location, doctor_type,
         symptoms, severity, language, slot_time, status, triage, district_id, created_by, client_ref)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'QUEUED',$11,$12,$13,$14)
       RETURNING ${CONSULT_COLS.replace(/c\./g, '')}`,
      [number, user.patientId, centreId, mode, location, doctorType, JSON.stringify(symptoms), severity,
        language, slotTime, triage, user.districtId || null, user.id, clientRef])).rows[0];
    return row;
  });
}

async function listConsultations({ user }) {
  let where; let params;
  if (user.role === 'citizen') { where = 'c.patient_id=$1'; params = [user.patientId]; }
  else if (user.role === 'doctor') { where = 'c.doctor_id=$1'; params = [user.doctorId]; }
  else if (user.role === 'officer') { where = 'c.district_id=$1'; params = [user.districtId]; }
  else throw forbidden();
  return db.many(
    `SELECT ${CONSULT_COLS}, p.full_name AS patient_name, du.full_name AS doctor_name
       FROM consultations c JOIN patients p ON p.id=c.patient_id
       LEFT JOIN doctors dr ON dr.id=c.doctor_id LEFT JOIN users du ON du.id=dr.user_id
      WHERE ${where} ORDER BY c.created_at DESC LIMIT 200`, params);
}

async function doctorQueue({ user }) {
  // Unassigned requests, this doctor's district first (or all if the doctor has no district).
  return db.many(
    `SELECT ${CONSULT_COLS}, p.full_name AS patient_name, p.gender, p.date_of_birth
       FROM consultations c JOIN patients p ON p.id=c.patient_id
      WHERE c.status IN ('REQUESTED','QUEUED') AND c.doctor_id IS NULL
        AND ($1::int IS NULL OR c.district_id=$1 OR c.district_id IS NULL)
      ORDER BY (c.severity='SEVERE') DESC, c.created_at LIMIT 100`, [user.districtId || null]);
}

async function canViewConsult(user, row) {
  if (user.role === 'citizen') return row.patient_id === user.patientId;
  if (user.role === 'doctor') return row.doctor_id === user.doctorId || row.doctor_id === null;
  if (user.role === 'officer') return row.district_id === user.districtId;
  return false;
}

async function getConsultation({ user, id }) {
  const row = await db.one(
    `SELECT ${CONSULT_COLS}, p.full_name AS patient_name, p.gender, p.date_of_birth, p.allergies,
            du.full_name AS doctor_name
       FROM consultations c JOIN patients p ON p.id=c.patient_id
       LEFT JOIN doctors dr ON dr.id=c.doctor_id LEFT JOIN users du ON du.id=dr.user_id
      WHERE c.id=$1`, [id]);
  if (!row) throw notFound('Consultation');
  if (!(await canViewConsult(user, row))) throw forbidden();
  return row;
}

async function claimConsultation({ user, id }) {
  return db.tx(async (c) => {
    const row = (await c.query('SELECT id, status, doctor_id FROM consultations WHERE id=$1 FOR UPDATE', [id])).rows[0];
    if (!row) throw notFound('Consultation');
    if (row.doctor_id && row.doctor_id !== user.doctorId) throw conflict('Another doctor is already attending this consultation');
    if (!['REQUESTED', 'QUEUED', 'IN_PROGRESS'].includes(row.status)) throw conflict(`Consultation is ${row.status}`);
    const updated = (await c.query(
      `UPDATE consultations SET doctor_id=$2, status='IN_PROGRESS' WHERE id=$1
       RETURNING id, consult_number, status, doctor_id`, [id, user.doctorId])).rows[0];
    return updated;
  });
}

async function cancelConsultation({ user, id, reason }) {
  const row = await db.one('SELECT id, patient_id, status FROM consultations WHERE id=$1', [id]);
  if (!row) throw notFound('Consultation');
  if (user.role === 'citizen' && row.patient_id !== user.patientId) throw forbidden();
  if (['COMPLETED', 'CANCELLED'].includes(row.status)) throw conflict(`Consultation is already ${row.status}`);
  return db.one(
    `UPDATE consultations SET status='CANCELLED', cancel_reason=$2 WHERE id=$1 RETURNING id, status`, [id, reason]);
}

/** Doctor completes the consult; optionally issues an e-prescription in the same transaction. */
async function completeConsultation({ user, id, data }) {
  const { complaints = null, findings = {}, diagnosis = null, advice = null,
    followUpDate = null, referral = null, prescription = null } = data;
  return db.tx(async (c) => {
    const row = (await c.query('SELECT * FROM consultations WHERE id=$1 FOR UPDATE', [id])).rows[0];
    if (!row) throw notFound('Consultation');
    if (row.doctor_id && row.doctor_id !== user.doctorId) throw forbidden('This consultation is attended by another doctor');
    if (row.status === 'COMPLETED') throw conflict('Consultation already completed');
    if (row.status === 'CANCELLED') throw conflict('Consultation was cancelled');

    let prescriptionId = row.prescription_id;
    if (prescription && prescription.items && prescription.items.length) {
      const rxNumber = await nextNumber(c, 'rx_number_seq', 'RX');
      const rx = (await c.query(
        `INSERT INTO prescriptions (rx_number, patient_id, doctor_id, source, external_ref, diagnosis, notes,
           verification_status, verified_by, verified_at, valid_until, district_id, created_by)
         VALUES ($1,$2,$3,'E_CONSULTATION',$4,$5,$6,'VERIFIED',$7, now(),
                 CURRENT_DATE + ($8 || ' days')::interval, $9, $7)
         RETURNING id`,
        [rxNumber, row.patient_id, user.doctorId, String(id), prescription.diagnosis || diagnosis || null,
          prescription.notes || null, user.id, String(prescription.validDays || config.rxValidityDays),
          row.district_id || user.districtId || null])).rows[0];
      for (const it of prescription.items) {
        let medId = it.medicineId || null;
        if (medId) {
          const m = (await c.query('SELECT id FROM medicines WHERE id=$1 AND is_active', [medId])).rows[0];
          if (!m) throw badRequest(`Unknown medicine id for ${it.medicineName}`);
        }
        await c.query(
          `INSERT INTO prescription_items (prescription_id, medicine_id, medicine_name, dosage, frequency,
             duration_days, quantity, route, instructions, refills_allowed)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
          [rx.id, medId, it.medicineName, it.dosage, it.frequency, it.durationDays, it.quantity,
            it.route || 'Oral', it.instructions || null, it.refillsAllowed || 0]);
      }
      prescriptionId = rx.id;
    }

    const updated = (await c.query(
      `UPDATE consultations SET status='COMPLETED', complaints=$2, findings=$3, diagnosis=$4, advice=$5,
         follow_up_date=$6, referral=$7, prescription_id=$8, completed_at=now(),
         doctor_id=COALESCE(doctor_id,$9)
       WHERE id=$1 RETURNING ${CONSULT_COLS.replace(/c\./g, '')}`,
      [id, complaints, JSON.stringify(findings), diagnosis, advice, followUpDate, referral, prescriptionId, user.doctorId])).rows[0];
    return updated;
  });
}

// ================================ Labs ======================================

async function listLabs({ districtId = null, q = null }) {
  return db.many(
    `SELECT id, name, nabl_accredited, nabl_certificate, district_id, address, pincode, phone,
            home_collection, is_demo
       FROM labs
      WHERE is_active AND ($1::int IS NULL OR district_id=$1)
        AND ($2::text IS NULL OR name ILIKE '%'||$2||'%')
      ORDER BY nabl_accredited DESC, name LIMIT 100`, [districtId, q]);
}

async function registerLab({ user, clientRef = null, data }) {
  const { name, nablAccredited = false, nablCertificate = null, districtId = user.districtId || null,
    address = null, pincode = null, phone = null, homeCollection = false } = data;
  return db.one(
    `INSERT INTO labs (name, nabl_accredited, nabl_certificate, district_id, address, pincode, phone,
       home_collection, registered_by, client_ref)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
     RETURNING id, name, nabl_accredited, district_id, home_collection`,
    [name, nablAccredited, nablCertificate, districtId, address, pincode, phone, homeCollection, user.id, clientRef]);
}

async function searchTests({ q = null }) {
  return db.many(
    `SELECT id, code, name, specimen, unit, ref_low, ref_high, ref_text, category, fasting_required
       FROM lab_tests WHERE is_active AND ($1::text IS NULL OR name ILIKE '%'||$1||'%' OR code ILIKE '%'||$1||'%')
      ORDER BY category, name LIMIT 200`, [q]);
}

/** Book a lab order with one or more tests. Reference ranges are snapshotted from the catalog. */
async function bookLabOrder({ user, clientRef = null, data }) {
  const { labId, tests = [], collectionMode = 'VISIT', slotTime = null, fasting = false,
    consultationId = null, notes = null } = data;
  if (!tests.length) throw badRequest('Select at least one test');
  return db.tx(async (c) => {
    if (clientRef) {
      const dup = (await c.query('SELECT id, order_number FROM lab_orders WHERE client_ref=$1', [clientRef])).rows[0];
      if (dup) return { ...dup, duplicate: true };
    }
    const lab = (await c.query('SELECT id, district_id FROM labs WHERE id=$1 AND is_active', [labId])).rows[0];
    if (!lab) throw notFound('Lab');
    const number = await nextNumber(c, 'lab_order_number_seq', 'LAB');
    const order = (await c.query(
      `INSERT INTO lab_orders (order_number, patient_id, lab_id, consultation_id, collection_mode, slot_time,
         fasting, notes, district_id, created_by, client_ref)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id, order_number, status`,
      [number, user.patientId, labId, consultationId, collectionMode, slotTime, fasting, notes,
        lab.district_id || user.districtId || null, user.id, clientRef])).rows[0];
    for (const t of tests) {
      let cat = null;
      if (t.labTestId) {
        cat = (await c.query('SELECT name, specimen, unit, ref_low, ref_high, ref_text FROM lab_tests WHERE id=$1', [t.labTestId])).rows[0];
        if (!cat) throw badRequest('Unknown lab_test id');
      }
      await c.query(
        `INSERT INTO lab_order_tests (lab_order_id, lab_test_id, test_name, specimen, unit, ref_low, ref_high, ref_text)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [order.id, t.labTestId || null, (cat && cat.name) || t.testName, cat ? cat.specimen : (t.specimen || null),
          cat ? cat.unit : (t.unit || null), cat ? cat.ref_low : null, cat ? cat.ref_high : null, cat ? cat.ref_text : null]);
    }
    return order;
  });
}

async function labOrderWhere(user) {
  if (user.role === 'citizen') return { where: 'o.patient_id=$1', params: [user.patientId] };
  if (user.role === 'lab') return { where: 'l.registered_by=$1', params: [user.id] };
  if (user.role === 'doctor') return { where: 'o.doctor_id=$1', params: [user.doctorId] };
  if (user.role === 'officer') return { where: 'o.district_id=$1', params: [user.districtId] };
  throw forbidden();
}

async function listLabOrders({ user, status = null }) {
  const { where, params } = await labOrderWhere(user);
  const p = [...params];
  let statusClause = '';
  if (status) { p.push(status); statusClause = ` AND o.status=$${p.length}`; }
  return db.many(
    `SELECT o.id, o.order_number, o.status, o.collection_mode, o.slot_time, o.fasting, o.has_critical,
            o.created_at, o.released_at, p.full_name AS patient_name, l.name AS lab_name,
            (SELECT count(*) FROM lab_order_tests WHERE lab_order_id=o.id)::int AS test_count
       FROM lab_orders o JOIN patients p ON p.id=o.patient_id JOIN labs l ON l.id=o.lab_id
      WHERE ${where}${statusClause} ORDER BY o.created_at DESC LIMIT 200`, p);
}

async function getLabOrderRow(id) {
  const o = await db.one(
    `SELECT o.*, p.full_name AS patient_name, p.gender, p.date_of_birth, l.name AS lab_name,
            l.nabl_accredited, l.registered_by AS lab_user_id
       FROM lab_orders o JOIN patients p ON p.id=o.patient_id JOIN labs l ON l.id=o.lab_id WHERE o.id=$1`, [id]);
  return o;
}

function canViewLabOrder(user, o) {
  if (user.role === 'citizen') return o.patient_id === user.patientId;
  if (user.role === 'lab') return o.lab_user_id === user.id;
  if (user.role === 'doctor') return o.doctor_id === user.doctorId;
  if (user.role === 'officer') return o.district_id === user.districtId;
  return false;
}

async function getLabOrder({ user, id }) {
  const o = await getLabOrderRow(id);
  if (!o) throw notFound('Lab order');
  if (!canViewLabOrder(user, o)) throw forbidden();
  o.tests = await db.many(
    `SELECT id, lab_test_id, test_name, specimen, unit, ref_low, ref_high, ref_text, result_value,
            result_numeric, flag, resulted_at FROM lab_order_tests WHERE lab_order_id=$1 ORDER BY created_at`, [id]);
  return o;
}

async function assertLabStaff(user, id, c = db) {
  const o = (await c.query(
    `SELECT o.id, o.status, l.registered_by AS lab_user_id FROM lab_orders o JOIN labs l ON l.id=o.lab_id WHERE o.id=$1`, [id])).rows[0];
  if (!o) throw notFound('Lab order');
  if (o.lab_user_id !== user.id && user.role !== 'officer') throw forbidden('Only the lab that received this order can update it');
  return o;
}

async function collectSample({ user, id }) {
  const o = await assertLabStaff(user, id);
  if (o.status !== 'BOOKED') throw conflict(`Order is ${o.status}`);
  return db.one(
    `UPDATE lab_orders SET status='SAMPLE_COLLECTED', collected_at=now() WHERE id=$1 RETURNING id, status`, [id]);
}

/** Compute a flag for a numeric result against its reference range. */
function autoFlag({ numeric, refLow, refHigh }) {
  if (numeric == null || (refLow == null && refHigh == null)) return null;
  if (refLow != null && numeric < Number(refLow)) return 'LOW';
  if (refHigh != null && numeric > Number(refHigh)) return 'HIGH';
  return 'NORMAL';
}

/** Lab staff enter results for the order's tests. `results`: [{testId, value, flag?}]. */
async function enterResults({ user, id, results }) {
  return db.tx(async (c) => {
    const o = await assertLabStaff(user, id, c);
    if (!['SAMPLE_COLLECTED', 'RESULT_READY'].includes(o.status)) throw conflict(`Results cannot be entered while order is ${o.status}`);
    let hasCritical = false;
    for (const r of results) {
      const existing = (await c.query('SELECT id, ref_low, ref_high FROM lab_order_tests WHERE id=$1 AND lab_order_id=$2', [r.testId, id])).rows[0];
      if (!existing) throw badRequest('A result refers to a test not in this order');
      const numeric = (r.value != null && r.value !== '' && !Number.isNaN(Number(r.value))) ? Number(r.value) : null;
      const flag = r.flag || autoFlag({ numeric, refLow: existing.ref_low, refHigh: existing.ref_high });
      if (flag === 'CRITICAL') hasCritical = true;
      await c.query(
        `UPDATE lab_order_tests SET result_value=$2, result_numeric=$3, flag=$4, resulted_at=now(), resulted_by=$5
          WHERE id=$1`, [r.testId, String(r.value ?? ''), numeric, flag, user.id]);
    }
    const updated = (await c.query(
      `UPDATE lab_orders SET status='RESULT_READY', has_critical = has_critical OR $2 WHERE id=$1
       RETURNING id, status, has_critical`, [id, hasCritical])).rows[0];
    return updated;
  });
}

async function releaseReport({ user, id }) {
  const o = await assertLabStaff(user, id);
  if (o.status !== 'RESULT_READY') throw conflict(`Report cannot be released while order is ${o.status}`);
  const pending = await db.one('SELECT 1 FROM lab_order_tests WHERE lab_order_id=$1 AND result_value IS NULL LIMIT 1', [id]);
  if (pending) throw conflict('Some tests do not have results yet');
  return db.one(
    `UPDATE lab_orders SET status='RELEASED', released_at=now() WHERE id=$1 RETURNING id, status, released_at`, [id]);
}

async function cancelLabOrder({ user, id, reason }) {
  const o = await getLabOrderRow(id);
  if (!o) throw notFound('Lab order');
  const isOwner = user.role === 'citizen' && o.patient_id === user.patientId;
  const isLab = user.role === 'lab' && o.lab_user_id === user.id;
  if (!isOwner && !isLab && user.role !== 'officer') throw forbidden();
  if (['RELEASED', 'CANCELLED'].includes(o.status)) throw conflict(`Order is already ${o.status}`);
  return db.one(
    `UPDATE lab_orders SET status='CANCELLED', cancel_reason=$2 WHERE id=$1 RETURNING id, status`, [id, reason]);
}

module.exports = {
  bookConsultation, listConsultations, doctorQueue, getConsultation, claimConsultation,
  cancelConsultation, completeConsultation,
  listLabs, registerLab, searchTests, bookLabOrder, listLabOrders, getLabOrder,
  collectSample, enterResults, releaseReport, cancelLabOrder,
};
