/**
 * rxnet module routes: e-Consultation (teleconsultation) + pathology labs.
 * Mounted at /api after authenticate.
 */
const router = require('express').Router();
const { validate, z, s } = require('../lib/validate');
const { requireRole } = require('../middleware/auth');
const { audit } = require('../lib/audit');
const rx = require('../services/rxnetService');

const idParam = z.object({ id: s.uuid });

// ---- Schemas: consultations --------------------------------------------------
const consultBody = z.object({
  mode: z.enum(['VIDEO', 'PHONE', 'CHAT']).optional().default('VIDEO'),
  location: z.enum(['HOME', 'CENTRE']).optional().default('HOME'),
  doctorType: s.text(60).optional(),
  symptoms: z.record(z.string(), z.any()).optional().default({}),
  severity: z.enum(['MILD', 'MODERATE', 'SEVERE']).optional(),
  language: s.text(30).optional(),
  slotTime: z.coerce.date().optional(),
  triage: s.text(200).optional(),
  centreId: s.uuid.optional(),
  clientRef: s.uuid.optional(),
});
const rxItem = z.object({
  medicineId: s.uuid.optional(),
  medicineName: s.reqText(2, 150),
  dosage: s.reqText(1, 60),
  frequency: s.reqText(1, 40),
  durationDays: z.coerce.number().int().min(1).max(365),
  quantity: z.coerce.number().int().min(1).max(10000),
  route: s.text(30).optional(),
  instructions: s.text(300).optional(),
  refillsAllowed: z.coerce.number().int().min(0).max(12).optional().default(0),
});
const completeBody = z.object({
  complaints: s.text(1000).optional(),
  findings: z.record(z.string(), z.any()).optional().default({}),
  diagnosis: s.text(500).optional(),
  advice: s.text(2000).optional(),
  followUpDate: s.date.optional(),
  referral: s.text(300).optional(),
  prescription: z.object({
    diagnosis: s.text(300).optional(),
    notes: s.text(1000).optional(),
    validDays: z.coerce.number().int().min(1).max(180).optional(),
    items: z.array(rxItem).min(1).max(30),
  }).optional(),
});
const cancelBody = z.object({ reason: s.reqText(3, 300) });

// ---- Schemas: labs -----------------------------------------------------------
const labBody = z.object({
  name: s.reqText(1, 160),
  nablAccredited: z.boolean().optional().default(false),
  nablCertificate: s.text(60).optional(),
  districtId: z.coerce.number().int().positive().optional(),
  address: s.text(300).optional(),
  pincode: s.text(10).optional(),
  phone: s.text(20).optional(),
  homeCollection: z.boolean().optional().default(false),
  clientRef: s.uuid.optional(),
});
const labOrderBody = z.object({
  labId: s.uuid,
  collectionMode: z.enum(['VISIT', 'HOME_COLLECTION']).optional().default('VISIT'),
  slotTime: z.coerce.date().optional(),
  fasting: z.boolean().optional().default(false),
  consultationId: s.uuid.optional(),
  notes: s.text(300).optional(),
  tests: z.array(z.object({
    labTestId: s.uuid.optional(),
    testName: s.text(150).optional(),
    specimen: s.text(60).optional(),
    unit: s.text(20).optional(),
  }).refine((t) => t.labTestId || t.testName, { message: 'labTestId or testName is required' })).min(1).max(30),
  clientRef: s.uuid.optional(),
});
const resultsBody = z.object({
  results: z.array(z.object({
    testId: s.uuid,
    value: z.union([z.string().max(100), z.number()]).optional(),
    flag: z.enum(['NORMAL', 'LOW', 'HIGH', 'CRITICAL', 'ABNORMAL']).optional(),
  })).min(1).max(50),
});
const LAB_STATUS = ['BOOKED', 'SAMPLE_COLLECTED', 'RESULT_READY', 'RELEASED', 'CANCELLED'];

const LAB = requireRole('lab', 'officer');

// ============================ Consultations =================================
router.post('/rxnet/consultations', requireRole('citizen'), validate(consultBody), async (req, res) => {
  const c = await rx.bookConsultation({ user: req.user, clientRef: req.body.clientRef, data: req.body });
  await audit({ req, action: 'CONSULT_BOOKED', entityType: 'consultation', entityId: c.id });
  res.status(c.duplicate ? 200 : 201).json(c);
});

router.get('/rxnet/consultations', requireRole('citizen', 'doctor', 'officer'), async (req, res) => {
  res.json(await rx.listConsultations({ user: req.user }));
});

router.get('/rxnet/consultations/doctor-queue', requireRole('doctor'), async (req, res) => {
  res.json(await rx.doctorQueue({ user: req.user }));
});

router.get('/rxnet/consultations/:id', validate(idParam, 'params'), async (req, res) => {
  res.json(await rx.getConsultation({ user: req.user, id: req.params.id }));
});

router.post('/rxnet/consultations/:id/claim', requireRole('doctor'), validate(idParam, 'params'), async (req, res) => {
  const out = await rx.claimConsultation({ user: req.user, id: req.params.id });
  await audit({ req, action: 'CONSULT_CLAIMED', entityType: 'consultation', entityId: out.id });
  res.json(out);
});

router.post('/rxnet/consultations/:id/complete', requireRole('doctor'), validate(idParam, 'params'), validate(completeBody), async (req, res) => {
  const out = await rx.completeConsultation({ user: req.user, id: req.params.id, data: req.body });
  await audit({ req, action: 'CONSULT_COMPLETED', entityType: 'consultation', entityId: out.id, details: { prescription: !!out.prescription_id } });
  res.json(out);
});

router.post('/rxnet/consultations/:id/cancel', requireRole('citizen', 'officer'), validate(idParam, 'params'), validate(cancelBody), async (req, res) => {
  const out = await rx.cancelConsultation({ user: req.user, id: req.params.id, reason: req.body.reason });
  await audit({ req, action: 'CONSULT_CANCELLED', entityType: 'consultation', entityId: out.id });
  res.json(out);
});

// ================================ Labs ======================================
router.get('/rxnet/labs', validate(z.object({ district: z.coerce.number().int().positive().optional(), q: s.text(60).optional() }), 'query'), async (req, res) => {
  res.json(await rx.listLabs({ districtId: req.validQuery.district ?? null, q: req.validQuery.q ?? null }));
});

router.post('/rxnet/labs', LAB, validate(labBody), async (req, res) => {
  const lab = await rx.registerLab({ user: req.user, clientRef: req.body.clientRef, data: req.body });
  await audit({ req, action: 'LAB_REGISTERED', entityType: 'lab', entityId: lab.id });
  res.status(201).json(lab);
});

router.get('/rxnet/lab-tests', validate(z.object({ q: s.text(60).optional() }), 'query'), async (req, res) => {
  res.json(await rx.searchTests({ q: req.validQuery.q ?? null }));
});

router.post('/rxnet/lab-orders', requireRole('citizen'), validate(labOrderBody), async (req, res) => {
  const order = await rx.bookLabOrder({ user: req.user, clientRef: req.body.clientRef, data: req.body });
  await audit({ req, action: 'LAB_ORDER_BOOKED', entityType: 'lab_order', entityId: order.id });
  res.status(order.duplicate ? 200 : 201).json(order);
});

router.get('/rxnet/lab-orders', validate(z.object({ status: z.enum(LAB_STATUS).optional() }), 'query'), async (req, res) => {
  res.json(await rx.listLabOrders({ user: req.user, status: req.validQuery.status ?? null }));
});

router.get('/rxnet/lab-orders/:id', validate(idParam, 'params'), async (req, res) => {
  res.json(await rx.getLabOrder({ user: req.user, id: req.params.id }));
});

router.post('/rxnet/lab-orders/:id/collect', LAB, validate(idParam, 'params'), async (req, res) => {
  const out = await rx.collectSample({ user: req.user, id: req.params.id });
  await audit({ req, action: 'LAB_SAMPLE_COLLECTED', entityType: 'lab_order', entityId: out.id });
  res.json(out);
});

router.post('/rxnet/lab-orders/:id/results', LAB, validate(idParam, 'params'), validate(resultsBody), async (req, res) => {
  const out = await rx.enterResults({ user: req.user, id: req.params.id, results: req.body.results });
  await audit({ req, action: 'LAB_RESULTS_ENTERED', entityType: 'lab_order', entityId: out.id, details: { hasCritical: out.has_critical } });
  res.json(out);
});

router.post('/rxnet/lab-orders/:id/release', LAB, validate(idParam, 'params'), async (req, res) => {
  const out = await rx.releaseReport({ user: req.user, id: req.params.id });
  await audit({ req, action: 'LAB_REPORT_RELEASED', entityType: 'lab_order', entityId: out.id });
  res.json(out);
});

router.post('/rxnet/lab-orders/:id/cancel', requireRole('citizen', 'lab', 'officer'), validate(idParam, 'params'), validate(cancelBody), async (req, res) => {
  const out = await rx.cancelLabOrder({ user: req.user, id: req.params.id, reason: req.body.reason });
  await audit({ req, action: 'LAB_ORDER_CANCELLED', entityType: 'lab_order', entityId: out.id });
  res.json(out);
});

module.exports = router;
