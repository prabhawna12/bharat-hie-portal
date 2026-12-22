/**
 * Patients (ABHA profile), prescriptions and consents.
 */
const router = require('express').Router();
const db = require('../db');
const config = require('../config');
const { validate, z, s } = require('../lib/validate');
const { requireRole } = require('../middleware/auth');
const { audit } = require('../lib/audit');
const { encryptField, lookupHash } = require('../lib/crypto');
const { badRequest, forbidden, notFound, conflict, consentRequired } = require('../lib/errors');
const consent = require('../services/consentService');
const storage = require('../services/storageService');
const { nextNumber } = require('../services/orderService');
const { abdm } = require('../integrations');

const patientCols = `p.id, p.full_name, p.mobile, p.abha_number_masked, p.abha_address, p.abha_verified, p.abha_verified_at,
  p.gender, p.date_of_birth, p.address, p.allergies, p.pmjay_beneficiary_id, p.district_id, d.name AS district`;

// ------------------------------------------------------------------ Patients
router.get('/patients/me', requireRole('citizen'), async (req, res) => {
  const p = await db.one(`SELECT ${patientCols} FROM patients p LEFT JOIN districts d ON d.id=p.district_id WHERE p.id=$1`, [req.user.patientId]);
  res.json(p);
});

const profileSchema = z.object({
  fullName: s.reqText(2, 120).optional(), gender: z.enum(['M', 'F', 'O', 'U']).optional(), dateOfBirth: s.date.optional(),
  address: s.text(300).optional(), districtId: z.coerce.number().int().optional(), allergies: s.text(300).optional(),
  pmjayBeneficiaryId: s.text(40).optional(),
});
router.patch('/patients/me', requireRole('citizen'), validate(profileSchema), async (req, res) => {
  const b = req.body;
  await db.query(
    `UPDATE patients SET full_name=COALESCE($2,full_name), gender=COALESCE($3,gender), date_of_birth=COALESCE($4,date_of_birth),
       address=COALESCE($5,address), district_id=COALESCE($6,district_id), allergies=COALESCE($7,allergies), pmjay_beneficiary_id=COALESCE($8,pmjay_beneficiary_id) WHERE id=$1`,
    [req.user.patientId, b.fullName, b.gender, b.dateOfBirth, b.address, b.districtId, b.allergies, b.pmjayBeneficiaryId]);
  await audit({ req, action: 'PATIENT_PROFILE_UPDATED', entityType: 'patient', entityId: req.user.patientId });
  res.json(await db.one(`SELECT ${patientCols} FROM patients p LEFT JOIN districts d ON d.id=p.district_id WHERE p.id=$1`, [req.user.patientId]));
});

/** Link & verify ABHA number (mock ABDM adapter until sandbox credentials exist). */
router.post('/patients/me/abha', requireRole('citizen'), validate(z.object({ abhaNumber: s.abha, abhaAddress: s.text(80).optional() })), async (req, res) => {
  const result = await abdm.verifyAbha(req.body.abhaNumber, { name: req.user.name });
  if (!result.verified) throw badRequest(result.reason || 'ABHA verification failed');
  const hash = lookupHash(req.body.abhaNumber);
  const taken = await db.one('SELECT id FROM patients WHERE abha_number_hash=$1 AND id<>$2', [hash, req.user.patientId]);
  if (taken) throw conflict('This ABHA number is already linked to another patient record');
  await db.query(
    `UPDATE patients SET abha_number_enc=$2, abha_number_hash=$3, abha_number_masked=$4, abha_address=COALESCE($5, abha_address), abha_verified=true, abha_verified_at=now() WHERE id=$1`,
    [req.user.patientId, encryptField(req.body.abhaNumber.replace(/\D/g, '')), hash, result.abhaNumberMasked, req.body.abhaAddress || null]);
  await audit({ req, action: 'ABHA_LINKED', entityType: 'patient', entityId: req.user.patientId, details: { mock: result.mock } });
  res.json({ ...result });
});

/** Doctor: find patient by ABHA number or mobile. Returns minimal identity only. */
router.get('/patients/search', requireRole('doctor', 'pharmacist'), async (req, res) => {
  const { abha, mobile } = req.query;
  let rows = [];
  if (abha) rows = await db.many(`SELECT ${patientCols} FROM patients p LEFT JOIN districts d ON d.id=p.district_id WHERE p.abha_number_hash=$1`, [lookupHash(abha)]);
  else if (mobile && /^[6-9]\d{9}$/.test(mobile)) rows = await db.many(`SELECT ${patientCols} FROM patients p LEFT JOIN districts d ON d.id=p.district_id WHERE p.mobile=$1`, [mobile]);
  else throw badRequest('Provide abha (14 digits) or mobile (10 digits)');
  await audit({ req, action: 'PATIENT_SEARCH', entityType: 'patient', details: { by: abha ? 'abha' : 'mobile', results: rows.length } });
  res.json(rows.map((p) => ({ id: p.id, full_name: p.full_name, gender: p.gender, date_of_birth: p.date_of_birth, abha_number_masked: p.abha_number_masked, abha_verified: p.abha_verified, district: p.district, mobileMasked: `XXXXXX${p.mobile.slice(-4)}` })));
});

/** Doctor registers a walk-in patient (no app account needed). */
router.post('/patients', requireRole('doctor'), validate(z.object({
  fullName: s.reqText(2, 120), mobile: s.mobile, gender: z.enum(['M', 'F', 'O', 'U']).optional(), dateOfBirth: s.date.optional(),
  abhaNumber: s.abha.optional(), districtId: z.coerce.number().int().optional(),
})), async (req, res) => {
  const b = req.body;
  let abhaFields = [null, null, null, false];
  if (b.abhaNumber) {
    const v = await abdm.verifyAbha(b.abhaNumber, { name: b.fullName });
    if (!v.verified) throw badRequest(v.reason || 'ABHA verification failed');
    const hash = lookupHash(b.abhaNumber);
    if (await db.one('SELECT 1 FROM patients WHERE abha_number_hash=$1', [hash])) throw conflict('A patient with this ABHA number already exists. Search instead.');
    abhaFields = [encryptField(b.abhaNumber.replace(/\D/g, '')), hash, v.abhaNumberMasked, true];
  }
  const user = await db.one('SELECT id FROM users WHERE mobile=$1 AND role=$2', [b.mobile, 'citizen']);
  const p = await db.one(
    `INSERT INTO patients (user_id, full_name, mobile, gender, date_of_birth, district_id, abha_number_enc, abha_number_hash, abha_number_masked, abha_verified, abha_verified_at)
     VALUES ((SELECT CASE WHEN EXISTS (SELECT 1 FROM patients WHERE user_id=$1) THEN NULL ELSE $1::uuid END),$2,$3,$4,$5,$6,$7,$8,$9,$10, CASE WHEN $10 THEN now() END) RETURNING id`,
    [user?.id || null, b.fullName, b.mobile, b.gender || null, b.dateOfBirth || null, b.districtId || req.user.districtId || null, ...abhaFields]);
  await audit({ req, action: 'PATIENT_REGISTERED', entityType: 'patient', entityId: p.id });
  res.status(201).json({ id: p.id });
});

/** Doctor: patient medical (prescription/dispense) history - requires HISTORY_VIEW consent. */
router.get('/patients/:id/history', requireRole('doctor'), async (req, res) => {
  const pid = req.params.id;
  const ok = await consent.hasConsent({ patientId: pid, granteeType: 'DOCTOR', granteeId: req.user.doctorId, purpose: 'HISTORY_VIEW' });
  if (!ok) {
    await audit({ req, action: 'HISTORY_ACCESS_DENIED', entityType: 'patient', entityId: pid });
    throw consentRequired('Patient has not granted you consent to view their history. Send a consent request.');
  }
  const patient = await db.one(`SELECT ${patientCols} FROM patients p LEFT JOIN districts d ON d.id=p.district_id WHERE p.id=$1`, [pid]);
  if (!patient) throw notFound('Patient');
  const prescriptions = await db.many(
    `SELECT rx.id, rx.rx_number, rx.issued_on, rx.diagnosis, rx.status, rx.source, u.full_name AS doctor,
            (SELECT json_agg(json_build_object('medicine', medicine_name, 'dosage', dosage, 'frequency', frequency, 'duration_days', duration_days)) FROM prescription_items WHERE prescription_id=rx.id) AS items
       FROM prescriptions rx LEFT JOIN doctors dr ON dr.id=rx.doctor_id LEFT JOIN users u ON u.id=dr.user_id
      WHERE rx.patient_id=$1 ORDER BY rx.created_at DESC LIMIT 50`, [pid]);
  const dispensed = await db.many(
    `SELECT o.order_number, o.delivered_at, m.name AS medicine, SUM(d.quantity)::int AS quantity
       FROM orders o JOIN dispensed_items d ON d.order_id=o.id AND NOT d.returned JOIN medicines m ON m.id=d.medicine_id
      WHERE o.patient_id=$1 AND o.status='DELIVERED' GROUP BY o.order_number, o.delivered_at, m.name ORDER BY o.delivered_at DESC LIMIT 100`, [pid]);
  await audit({ req, action: 'HISTORY_VIEWED', entityType: 'patient', entityId: pid });
  res.json({ patient: { ...patient, mobile: `XXXXXX${patient.mobile.slice(-4)}` }, prescriptions, dispensed });
});

// ------------------------------------------------------------- Prescriptions
const itemSchema = z.object({
  medicineId: s.uuid.optional(), medicineName: s.reqText(2, 150), dosage: s.reqText(1, 60), frequency: s.reqText(1, 40),
  durationDays: z.coerce.number().int().min(1).max(365), quantity: z.coerce.number().int().min(1).max(10000),
  route: s.text(30).optional(), instructions: s.text(300).optional(), refillsAllowed: z.coerce.number().int().min(0).max(12).default(0),
});

async function insertItems(c, rxId, items) {
  for (const it of items) {
    let medId = it.medicineId || null;
    if (medId) {
      const m = (await c.query('SELECT id FROM medicines WHERE id=$1 AND is_active', [medId])).rows[0];
      if (!m) throw badRequest(`Unknown medicine id for ${it.medicineName}`);
    }
    await c.query(
      `INSERT INTO prescription_items (prescription_id, medicine_id, medicine_name, dosage, frequency, duration_days, quantity, route, instructions, refills_allowed)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [rxId, medId, it.medicineName, it.dosage, it.frequency, it.durationDays, it.quantity, it.route || 'Oral', it.instructions || null, it.refillsAllowed || 0]);
  }
}

/** Doctor creates an e-prescription. */
router.post('/prescriptions', requireRole('doctor'), validate(z.object({
  patientId: s.uuid, diagnosis: s.text(300).optional(), notes: s.text(1000).optional(),
  validDays: z.coerce.number().int().min(1).max(180).optional(), items: z.array(itemSchema).min(1).max(30), clientRef: s.uuid.optional(),
})), async (req, res) => {
  const b = req.body;
  const out = await db.tx(async (c) => {
    if (b.clientRef) {
      const dup = (await c.query('SELECT id, rx_number FROM prescriptions WHERE client_ref=$1', [b.clientRef])).rows[0];
      if (dup) return { ...dup, duplicate: true };
    }
    const p = (await c.query('SELECT id, district_id FROM patients WHERE id=$1', [b.patientId])).rows[0];
    if (!p) throw notFound('Patient');
    const rxNumber = await nextNumber(c, 'rx_number_seq', 'RX');
    const rx = (await c.query(
      `INSERT INTO prescriptions (rx_number, patient_id, doctor_id, source, diagnosis, notes, verification_status, verified_by, verified_at, valid_until, district_id, created_by, client_ref)
       VALUES ($1,$2,$3,'E_PRESCRIPTION',$4,$5,'VERIFIED',$6, now(), CURRENT_DATE + ($7 || ' days')::interval, $8, $6, $9) RETURNING id, rx_number`,
      [rxNumber, b.patientId, req.user.doctorId, b.diagnosis || null, b.notes || null, req.user.id, String(b.validDays || config.rxValidityDays), p.district_id || req.user.districtId, b.clientRef || null])).rows[0];
    await insertItems(c, rx.id, b.items);
    // Issuing doctor keeps access to this patient's history for continuity of care.
    await audit({ req, action: 'PRESCRIPTION_CREATED', entityType: 'prescription', entityId: rx.id, details: { rxNumber, items: b.items.length } }, c);
    return rx;
  });
  res.status(out.duplicate ? 200 : 201).json(out);
});

/** Citizen uploads a paper prescription (PDF/JPEG/PNG as base64; stored encrypted). */
router.post('/prescriptions/upload', requireRole('citizen'), validate(z.object({
  fileName: s.reqText(1, 200), mimeType: z.enum(['application/pdf', 'image/jpeg', 'image/png']), dataBase64: z.string().min(10).max(8_000_000),
  doctorName: s.text(120).optional(), notes: s.text(500).optional(), issuedOn: s.date.optional(), clientRef: s.uuid.optional(),
})), async (req, res) => {
  const b = req.body;
  const out = await db.tx(async (c) => {
    if (b.clientRef) {
      const dup = (await c.query('SELECT id, rx_number FROM prescriptions WHERE client_ref=$1', [b.clientRef])).rows[0];
      if (dup) return { ...dup, duplicate: true };
    }
    const buffer = Buffer.from(b.dataBase64.replace(/^data:[^,]+,/, ''), 'base64');
    const fileId = await storage.saveFile({ buffer, mimeType: b.mimeType, originalName: b.fileName, kind: 'PRESCRIPTION', patientId: req.user.patientId, uploadedBy: req.user.id }, c);
    const rxNumber = await nextNumber(c, 'rx_number_seq', 'RXU');
    const issued = b.issuedOn || new Date().toISOString().slice(0, 10);
    const rx = (await c.query(
      `INSERT INTO prescriptions (rx_number, patient_id, source, notes, file_id, issued_on, valid_until, district_id, created_by, client_ref)
       VALUES ($1,$2,'UPLOAD',$3,$4,$5::date,$5::date + ($6 || ' days')::interval,$7,$8,$9) RETURNING id, rx_number`,
      [rxNumber, req.user.patientId, [b.doctorName && `Doctor: ${b.doctorName}`, b.notes].filter(Boolean).join(' | ') || null, fileId, issued, String(config.rxValidityDays), req.user.districtId, req.user.id, b.clientRef || null])).rows[0];
    await audit({ req, action: 'PRESCRIPTION_UPLOADED', entityType: 'prescription', entityId: rx.id }, c);
    return rx;
  });
  res.status(out.duplicate ? 200 : 201).json(out);
});

/** Role-scoped prescription list. */
router.get('/prescriptions', async (req, res) => {
  const u = req.user;
  let where; let params;
  if (u.role === 'citizen') { where = 'rx.patient_id=$1'; params = [u.patientId]; }
  else if (u.role === 'doctor') { where = 'rx.doctor_id=$1'; params = [u.doctorId]; }
  else if (u.role === 'pharmacist') { where = `EXISTS (SELECT 1 FROM orders o WHERE o.prescription_id=rx.id AND o.pharmacy_id=$1)`; params = [u.pharmacyId]; }
  else if (u.role === 'officer') { where = 'rx.district_id=$1'; params = [u.districtId]; }
  else throw forbidden();
  const rows = await db.many(
    `SELECT rx.id, rx.rx_number, rx.source, rx.status, rx.verification_status, rx.issued_on, rx.valid_until, rx.diagnosis, rx.file_id IS NOT NULL AS has_file,
            p.full_name AS patient_name, du.full_name AS doctor_name,
            (SELECT count(*) FROM prescription_items WHERE prescription_id=rx.id)::int AS item_count,
            (SELECT json_build_object('id', o.id, 'order_number', o.order_number, 'status', o.status, 'pharmacy', ph.name)
               FROM orders o JOIN pharmacies ph ON ph.id=o.pharmacy_id WHERE o.prescription_id=rx.id ORDER BY o.created_at DESC LIMIT 1) AS latest_order
       FROM prescriptions rx JOIN patients p ON p.id=rx.patient_id
       LEFT JOIN doctors dr ON dr.id=rx.doctor_id LEFT JOIN users du ON du.id=dr.user_id
      WHERE ${where} ORDER BY rx.created_at DESC LIMIT 200`, params);
  res.json(rows);
});

async function canViewRx(u, rx) {
  if (u.role === 'citizen') return rx.patient_id === u.patientId;
  if (u.role === 'doctor') return rx.doctor_id === u.doctorId;
  if (u.role === 'officer') return rx.district_id === u.districtId;
  if (u.role === 'pharmacist') {
    const routed = await db.one('SELECT 1 FROM orders WHERE prescription_id=$1 AND pharmacy_id=$2', [rx.id, u.pharmacyId]);
    if (!routed) return false;
    const ok = await consent.hasConsent({ patientId: rx.patient_id, granteeType: 'PHARMACY', granteeId: u.pharmacyId, purpose: 'PRESCRIPTION_FULFILMENT' });
    if (!ok) throw consentRequired('Patient has revoked this pharmacy\'s access to the prescription');
    return true;
  }
  return false;
}

router.get('/prescriptions/:id', async (req, res) => {
  const rx = await db.one(
    `SELECT rx.*, p.full_name AS patient_name, p.allergies, p.abha_number_masked, du.full_name AS doctor_name, dr.hpr_verified AS doctor_verified, dr.registration_number AS doctor_registration
       FROM prescriptions rx JOIN patients p ON p.id=rx.patient_id LEFT JOIN doctors dr ON dr.id=rx.doctor_id LEFT JOIN users du ON du.id=dr.user_id WHERE rx.id=$1`, [req.params.id]);
  if (!rx) throw notFound('Prescription');
  if (!(await canViewRx(req.user, rx))) throw forbidden('You cannot view this prescription');
  rx.items = await db.many(`SELECT pi.*, m.schedule, m.name AS master_name FROM prescription_items pi LEFT JOIN medicines m ON m.id=pi.medicine_id WHERE pi.prescription_id=$1`, [rx.id]);
  res.json(rx);
});

router.get('/prescriptions/:id/file', async (req, res) => {
  const rx = await db.one('SELECT * FROM prescriptions WHERE id=$1', [req.params.id]);
  if (!rx || !rx.file_id) throw notFound('Prescription file');
  if (!(await canViewRx(req.user, rx))) throw forbidden();
  const { meta, buffer } = await storage.readFile(rx.file_id);
  await audit({ req, action: 'PRESCRIPTION_FILE_VIEWED', entityType: 'prescription', entityId: rx.id });
  res.set({ 'Content-Type': meta.mime_type, 'Content-Disposition': `inline; filename="${meta.original_name}"`, 'Cache-Control': 'no-store' }).send(buffer);
});

/** Pharmacist verifies an uploaded prescription and maps medicines to the master. */
router.post('/prescriptions/:id/verify', requireRole('pharmacist'), validate(z.object({
  decision: z.enum(['VERIFIED', 'REJECTED']), note: s.text(500).optional(), items: z.array(itemSchema.extend({ medicineId: s.uuid })).optional(),
})), async (req, res) => {
  const b = req.body;
  const out = await db.tx(async (c) => {
    const rx = (await c.query('SELECT * FROM prescriptions WHERE id=$1 FOR UPDATE', [req.params.id])).rows[0];
    if (!rx) throw notFound('Prescription');
    if (!(await canViewRx(req.user, rx))) throw forbidden('Prescription is not routed to your pharmacy');
    if (rx.source !== 'UPLOAD') throw conflict('Only uploaded prescriptions need pharmacist verification');
    if (rx.verification_status !== 'PENDING') throw conflict(`Prescription already ${rx.verification_status}`);
    if (b.decision === 'VERIFIED') {
      if (!b.items?.length) throw badRequest('Add the medicines read from the prescription before verifying');
      await insertItems(c, rx.id, b.items);
    } else if (!b.note) throw badRequest('A note is required when rejecting');
    await c.query('UPDATE prescriptions SET verification_status=$2, verified_by=$3, verified_at=now(), verification_note=$4 WHERE id=$1', [rx.id, b.decision, req.user.id, b.note || null]);
    await audit({ req, action: `PRESCRIPTION_${b.decision}`, entityType: 'prescription', entityId: rx.id, details: { note: b.note || null } }, c);
    return { id: rx.id, verification_status: b.decision };
  });
  res.json(out);
});

router.post('/prescriptions/:id/cancel', requireRole('doctor'), validate(z.object({ reason: s.reqText(3, 300) })), async (req, res) => {
  const rx = await db.one('SELECT * FROM prescriptions WHERE id=$1', [req.params.id]);
  if (!rx) throw notFound('Prescription');
  if (rx.doctor_id !== req.user.doctorId) throw forbidden();
  const open = await db.one(`SELECT 1 FROM orders WHERE prescription_id=$1 AND status IN ('ACCEPTED','READY')`, [rx.id]);
  if (open) throw conflict('Prescription is being processed by a pharmacy; ask the pharmacy to reject the order first');
  await db.query(`UPDATE prescriptions SET status='CANCELLED', notes=COALESCE(notes,'')||' [Cancelled: '||$2||']' WHERE id=$1`, [rx.id, req.body.reason]);
  await audit({ req, action: 'PRESCRIPTION_CANCELLED', entityType: 'prescription', entityId: rx.id, details: { reason: req.body.reason } });
  res.json({ ok: true });
});

// ------------------------------------------------------------------ Consents
router.get('/consents', requireRole('citizen', 'doctor'), async (req, res) => {
  const u = req.user;
  const rows = await db.many(
    `SELECT c.*, COALESCE(ph.name, du.full_name, 'Shared Health Record') AS grantee_name, pt.full_name AS patient_name
       FROM patient_consents c JOIN patients pt ON pt.id=c.patient_id
       LEFT JOIN pharmacies ph ON c.grantee_type='PHARMACY' AND ph.id=c.grantee_id
       LEFT JOIN doctors dr ON c.grantee_type='DOCTOR' AND dr.id=c.grantee_id LEFT JOIN users du ON du.id=dr.user_id
      WHERE ${u.role === 'citizen' ? 'c.patient_id=$1' : "c.grantee_type='DOCTOR' AND c.grantee_id=$1"}
      ORDER BY c.created_at DESC`, [u.role === 'citizen' ? u.patientId : u.doctorId]);
  res.json(rows);
});

router.post('/consents', requireRole('citizen'), validate(z.object({
  granteeType: z.enum(['DOCTOR', 'PHARMACY', 'SHR']), granteeId: s.uuid.optional(),
  purpose: z.enum(['CAREMGT', 'PRESCRIPTION_FULFILMENT', 'HISTORY_VIEW', 'SHR_SHARE']), days: z.coerce.number().int().min(1).max(730).default(180),
})), async (req, res) => {
  const b = req.body;
  if (b.granteeType !== 'SHR' && !b.granteeId) throw badRequest('granteeId is required');
  const id = await consent.grant({ patientId: req.user.patientId, granteeType: b.granteeType, granteeId: b.granteeType === 'SHR' ? null : b.granteeId, purpose: b.purpose, hiTypes: ['Prescription', 'DispenseRecord'], days: b.days, requestedBy: req.user.id });
  await audit({ req, action: 'CONSENT_GRANTED', entityType: 'consent', entityId: id, details: b });
  res.status(201).json({ id, alreadyActive: !id });
});

router.post('/consents/:id/:action', requireRole('citizen'), async (req, res) => {
  const { id, action } = req.params;
  if (!['revoke', 'approve', 'deny'].includes(action)) throw notFound('Action');
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw notFound('Consent');
  const cRow = await db.one('SELECT * FROM patient_consents WHERE id=$1', [id]);
  if (!cRow || cRow.patient_id !== req.user.patientId) throw notFound('Consent');
  const next = { revoke: ['GRANTED', 'REVOKED'], approve: ['REQUESTED', 'GRANTED'], deny: ['REQUESTED', 'DENIED'] }[action];
  if (cRow.status !== next[0]) throw conflict(`Consent is ${cRow.status}`);
  await db.query(
    `UPDATE patient_consents SET status=$2, revoked_at = CASE WHEN $2='REVOKED' THEN now() ELSE revoked_at END,
       granted_at = CASE WHEN $2='GRANTED' THEN now() ELSE granted_at END,
       expires_at = CASE WHEN $2='GRANTED' THEN now() + interval '180 days' ELSE expires_at END WHERE id=$1`, [id, next[1]]);
  await audit({ req, action: `CONSENT_${next[1]}`, entityType: 'consent', entityId: id });
  res.json({ id, status: next[1] });
});

/** Doctor requests consent to view a patient's history (patient approves in their dashboard). */
router.post('/consents/request', requireRole('doctor'), validate(z.object({ patientId: s.uuid, note: s.text(300).optional() })), async (req, res) => {
  const existing = await db.one(`SELECT id, status FROM patient_consents WHERE patient_id=$1 AND grantee_type='DOCTOR' AND grantee_id=$2 AND purpose='HISTORY_VIEW' AND status IN ('REQUESTED','GRANTED') AND (expires_at IS NULL OR expires_at>now())`, [req.body.patientId, req.user.doctorId]);
  if (existing) return res.json({ id: existing.id, status: existing.status, existing: true });
  const cm = await abdm.requestConsent({ patientId: req.body.patientId, purpose: 'HISTORY_VIEW', hiTypes: ['Prescription', 'DispenseRecord'] });
  const r = await db.one(
    `INSERT INTO patient_consents (patient_id, grantee_type, grantee_id, purpose, hi_types, status, requested_by, request_note, abdm_consent_artefact_id)
     VALUES ($1,'DOCTOR',$2,'HISTORY_VIEW',ARRAY['Prescription','DispenseRecord'],'REQUESTED',$3,$4,$5) RETURNING id, status`,
    [req.body.patientId, req.user.doctorId, req.user.id, req.body.note || null, cm.consentRequestId]);
  const p = await db.one('SELECT user_id FROM patients WHERE id=$1', [req.body.patientId]);
  if (p?.user_id) {
    await db.query(`INSERT INTO notifications (user_id, channel, template_key, body, status, sent_at) VALUES ($1,'IN_APP','CONSENT_REQUEST',$2,'SENT',now())`,
      [p.user_id, `Dr. ${req.user.name} requested access to your prescription history. Review it under Consents.`]);
  }
  await audit({ req, action: 'CONSENT_REQUESTED', entityType: 'consent', entityId: r.id, details: { mock: cm.mock } });
  res.status(201).json(r);
});

module.exports = router;
