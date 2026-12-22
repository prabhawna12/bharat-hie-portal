/**
 * Interoperability endpoints for other Bharat HIE modules (API-key authenticated).
 *  1. e-Consultation  -> POST /api/interop/econsultation/prescriptions
 *  2. Shared Health Record <- outbox (see jobs/shrSync) ; GET /api/interop/shr/outbox for monitoring
 *  3. District Dashboard / HMIS -> GET /api/interop/hmis/districts/:code/summary
 * Contracts are documented in docs/API.md.
 */
const router = require('express').Router();
const db = require('../db');
const config = require('../config');
const { validate, z, s } = require('../lib/validate');
const { requireInteropKey } = require('../middleware/auth');
const { audit } = require('../lib/audit');
const { lookupHash } = require('../lib/crypto');
const { notFound, conflict, badRequest } = require('../lib/errors');
const { nextNumber } = require('../services/orderService');
const { districtOverview, shortageRows } = require('./reports');

router.use(requireInteropKey);

router.post('/econsultation/prescriptions', validate(z.object({
  externalRef: s.reqText(3, 80),
  patient: z.object({ abhaNumber: s.abha.optional(), mobile: s.mobile, name: s.reqText(2, 120) }),
  doctor: z.object({ hprId: s.reqText(3, 60) }),
  diagnosis: s.text(300).optional(),
  validDays: z.coerce.number().int().min(1).max(180).optional(),
  items: z.array(z.object({ medicineName: s.reqText(2, 150), medicineId: s.uuid.optional(), dosage: s.reqText(1, 60), frequency: s.reqText(1, 40), durationDays: z.coerce.number().int().min(1).max(365), quantity: z.coerce.number().int().min(1) })).min(1),
})), async (req, res) => {
  const b = req.body;
  const out = await db.tx(async (c) => {
    const dup = (await c.query(`SELECT id, rx_number FROM prescriptions WHERE source='E_CONSULTATION' AND external_ref=$1`, [b.externalRef])).rows[0];
    if (dup) return { ...dup, duplicate: true };
    const doctor = (await c.query('SELECT d.id, u.id AS user_id, u.district_id FROM doctors d JOIN users u ON u.id=d.user_id WHERE d.hpr_id=$1', [b.doctor.hprId])).rows[0];
    if (!doctor) throw notFound('Doctor with this HPR ID');
    let patient = b.patient.abhaNumber ? (await c.query('SELECT id, district_id FROM patients WHERE abha_number_hash=$1', [lookupHash(b.patient.abhaNumber)])).rows[0] : null;
    if (!patient) patient = (await c.query('SELECT id, district_id FROM patients WHERE mobile=$1 ORDER BY created_at LIMIT 1', [b.patient.mobile])).rows[0];
    if (!patient) patient = (await c.query('INSERT INTO patients (full_name, mobile) VALUES ($1,$2) RETURNING id, district_id', [b.patient.name, b.patient.mobile])).rows[0];
    const rxNumber = await nextNumber(c, 'rx_number_seq', 'RXE');
    const rx = (await c.query(
      `INSERT INTO prescriptions (rx_number, patient_id, doctor_id, source, external_ref, diagnosis, verification_status, valid_until, district_id, created_by)
       VALUES ($1,$2,$3,'E_CONSULTATION',$4,$5,'VERIFIED', CURRENT_DATE + ($6 || ' days')::interval, $7, $8) RETURNING id, rx_number`,
      [rxNumber, patient.id, doctor.id, b.externalRef, b.diagnosis || null, String(b.validDays || config.rxValidityDays), patient.district_id || doctor.district_id, doctor.user_id])).rows[0];
    for (const it of b.items) {
      let medId = it.medicineId || null;
      if (!medId) medId = (await c.query('SELECT id FROM medicines WHERE lower(name)=lower($1) LIMIT 1', [it.medicineName])).rows[0]?.id || null;
      await c.query(`INSERT INTO prescription_items (prescription_id, medicine_id, medicine_name, dosage, frequency, duration_days, quantity) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [rx.id, medId, it.medicineName, it.dosage, it.frequency, it.durationDays, it.quantity]);
    }
    await audit({ req, action: 'ECONSULT_RX_RECEIVED', entityType: 'prescription', entityId: rx.id, details: { externalRef: b.externalRef } }, c);
    return rx;
  });
  res.status(out.duplicate ? 200 : 201).json({ prescriptionId: out.id, rxNumber: out.rx_number, duplicate: !!out.duplicate });
});

router.get('/hmis/districts/:code/summary', async (req, res) => {
  const d = await db.one('SELECT id, code, name, state FROM districts WHERE code=$1', [req.params.code]);
  if (!d) throw notFound('District');
  const overview = await districtOverview(d.id);
  const shortages = await shortageRows(d.id);
  res.json({ district: d, generatedAt: new Date().toISOString(), fillRatePercent: overview.fill_rate, orders: { total: overview.total_orders, delivered: overview.delivered, rejected: overview.rejected, open: overview.open_orders }, schemes: overview.schemes, shortages });
});

router.get('/shr/outbox', async (_req, res) => {
  res.json(await db.many('SELECT id, target, event_type, entity_id, status, attempts, last_error, created_at, delivered_at FROM interop_outbox ORDER BY created_at DESC LIMIT 100'));
});

/** Build a FHIR R4-style MedicationDispense bundle for an order (used by the SHR sync job). */
async function buildDispenseBundle(orderId) {
  const o = await db.one(`SELECT o.*, p.full_name, p.abha_address, ph.name AS pharmacy, ph.hfr_id FROM orders o JOIN patients p ON p.id=o.patient_id JOIN pharmacies ph ON ph.id=o.pharmacy_id WHERE o.id=$1`, [orderId]);
  if (!o) throw badRequest('Order missing');
  const items = await db.many(`SELECT d.quantity, m.name, m.generic_name, b.batch_number, b.expiry_date FROM dispensed_items d JOIN medicines m ON m.id=d.medicine_id JOIN stock_batches b ON b.id=d.batch_id WHERE d.order_id=$1 AND NOT d.returned`, [orderId]);
  return {
    resourceType: 'Bundle', type: 'collection', timestamp: new Date().toISOString(),
    entry: items.map((i, idx) => ({
      resource: {
        resourceType: 'MedicationDispense', id: `${o.id}-${idx}`, status: 'completed',
        medicationCodeableConcept: { text: `${i.name} (${i.generic_name})` },
        subject: { display: o.full_name, identifier: o.abha_address ? { system: 'https://healthid.abdm.gov.in', value: o.abha_address } : undefined },
        performer: [{ actor: { display: o.pharmacy, identifier: o.hfr_id ? { system: 'https://facility.abdm.gov.in', value: o.hfr_id } : undefined } }],
        quantity: { value: i.quantity }, whenHandedOver: o.delivered_at,
        note: [{ text: `Batch ${i.batch_number}, expiry ${i.expiry_date}` }],
      },
    })),
  };
}

module.exports = router;
module.exports.buildDispenseBundle = buildDispenseBundle;
void conflict;
