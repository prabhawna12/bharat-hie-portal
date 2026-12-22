/**
 * Care-loop module routes (Arogya Mandir family plans, ASHA/ANM, PHC/AAM centres).
 * Mounted at /api after authenticate, so req.user is always present.
 */
const router = require('express').Router();
const { validate, z, s } = require('../lib/validate');
const { requireRole } = require('../middleware/auth');
const { audit } = require('../lib/audit');
const care = require('../services/careService');

// ---- Schemas ----------------------------------------------------------------
const memberSchema = z.object({
  name: s.reqText(1, 120),
  sex: z.enum(['M', 'F', 'O', 'U']).optional(),
  dateOfBirth: s.date.optional(),
  relation: s.text(40).optional(),
  conditions: z.record(z.string(), z.any()).optional().default({}),
});
const familyBody = z.object({
  headName: s.reqText(1, 120),
  mobile: s.mobile,
  village: s.text(120).optional(),
  state: s.text(60).optional(),
  survey: z.record(z.string(), z.any()).optional().default({}),
  riskFlags: z.array(s.text(40)).max(40).optional().default([]),
  members: z.array(memberSchema).max(30).optional().default([]),
  clientRef: s.uuid.optional(),
});
const planItemsBody = z.object({
  items: z.array(z.object({
    memberId: s.uuid,
    code: s.reqText(1, 60),
    title: s.reqText(1, 200),
    category: s.text(40).optional(),
    dueDate: s.date.optional(),
    status: z.enum(['overdue', 'due', 'ongoing', 'later', 'done']).optional(),
  })).min(1).max(500),
});
const doneBody = z.object({ note: s.text(300).optional() });
const visitRequestBody = z.object({ familyId: s.uuid, reason: s.text(300).optional(), clientRef: s.uuid.optional() });
const centreBody = z.object({
  name: s.reqText(1, 160),
  centreType: z.enum(['AAM', 'PHC', 'SHC', 'CHC']).optional(),
  districtId: z.coerce.number().int().positive().optional(),
  village: s.text(120).optional(),
  address: s.text(300).optional(),
  phone: s.text(20).optional(),
  schedule: z.record(z.string(), z.any()).optional().default({}),
  clientRef: s.uuid.optional(),
});
const tokenBody = z.object({
  familyId: s.uuid.optional(),
  memberId: s.uuid.optional(),
  patientName: s.text(120).optional(),
  mobile: s.mobile.optional(),
  reason: s.text(200).optional(),
  clientRef: s.uuid.optional(),
});
const tokenStatusBody = z.object({ status: z.enum(['WAITING', 'CALLED', 'DONE', 'CANCELLED']) });
const visitBody = z.object({
  familyId: s.uuid.optional(),
  memberId: s.uuid.optional(),
  visitDate: s.date.optional(),
  purpose: s.text(60).optional(),
  dangerSigns: z.array(s.text(60)).max(30).optional().default([]),
  findings: z.record(z.string(), z.any()).optional().default({}),
  referralAdvice: z.enum(['URGENT', 'NORMAL', 'NONE']).optional().default('NONE'),
  notes: s.text(500).optional(),
  centreId: s.uuid.optional(),
  clientRef: s.uuid.optional(),
});
const referralBody = z.object({
  familyId: s.uuid.optional(),
  memberId: s.uuid.optional(),
  centreId: s.uuid,
  reason: s.text(200).optional(),
  urgency: z.enum(['URGENT', 'NORMAL']).optional().default('NORMAL'),
});
const closeBody = z.object({ outcome: s.reqText(1, 500) });
const statusBody = z.object({ status: z.enum(['OPEN', 'SCHEDULED', 'DONE', 'CANCELLED']) });
const centreQuery = z.object({ district: z.coerce.number().int().positive().optional(), q: s.text(60).optional() });
const dateQuery = z.object({ date: s.date.optional() });

const CITIZEN = requireRole('citizen', 'officer');
const ASHA = requireRole('asha', 'anm', 'officer');
const STAFF = requireRole('asha', 'anm', 'aam', 'officer');

// ---- Citizen: family plan ----------------------------------------------------
router.get('/care/family', CITIZEN, async (req, res) => {
  res.json(await care.getMyFamily(req.user.id));
});

router.put('/care/family', CITIZEN, validate(familyBody), async (req, res) => {
  const family = await care.saveMyFamily({
    userId: req.user.id, districtId: req.user.districtId || null, clientRef: req.body.clientRef, data: req.body,
  });
  await audit({ req, action: 'CARE_FAMILY_SAVE', entityType: 'care_family', entityId: family.id });
  res.status(201).json(family);
});

router.post('/care/plan/items', CITIZEN, validate(planItemsBody), async (req, res) => {
  res.json(await care.savePlanItems({ userId: req.user.id, items: req.body.items }));
});

router.post('/care/plan/items/:id/done', validate(z.object({ id: s.uuid }), 'params'), validate(doneBody), async (req, res) => {
  const out = await care.markPlanItemDone({ user: req.user, itemId: req.params.id, note: req.body.note });
  await audit({ req, action: 'CARE_PLAN_ITEM_DONE', entityType: 'care_plan_item', entityId: out.id });
  res.json(out);
});

router.post('/care/visit-requests', CITIZEN, validate(visitRequestBody), async (req, res) => {
  const out = await care.requestVisit({ user: req.user, familyId: req.body.familyId, reason: req.body.reason, clientRef: req.body.clientRef });
  await audit({ req, action: 'CARE_VISIT_REQUEST', entityType: 'care_visit_request', entityId: out.id });
  res.status(201).json(out);
});

// ---- Centres & OPD tokens ----------------------------------------------------
router.get('/care/centres', validate(centreQuery, 'query'), async (req, res) => {
  res.json(await care.listCentres({ districtId: req.validQuery.district ?? null, q: req.validQuery.q ?? null }));
});

router.post('/care/centres', STAFF, validate(centreBody), async (req, res) => {
  const centre = await care.registerCentre({ user: req.user, clientRef: req.body.clientRef, data: req.body });
  await audit({ req, action: 'CARE_CENTRE_REGISTER', entityType: 'aam_centre', entityId: centre.id });
  res.status(201).json(centre);
});

router.post('/care/centres/:id/tokens', validate(z.object({ id: s.uuid }), 'params'), validate(tokenBody), async (req, res) => {
  const token = await care.takeOpdToken({ user: req.user, centreId: req.params.id, data: req.body });
  await audit({ req, action: 'CARE_OPD_TOKEN', entityType: 'aam_opd_token', entityId: token.id });
  res.status(201).json(token);
});

router.get('/care/centres/:id/queue', STAFF, validate(z.object({ id: s.uuid }), 'params'), validate(dateQuery, 'query'), async (req, res) => {
  res.json(await care.getCentreQueue({ user: req.user, centreId: req.params.id, date: req.validQuery.date ?? null }));
});

router.post('/care/tokens/:id/status', STAFF, validate(z.object({ id: s.uuid }), 'params'), validate(tokenStatusBody), async (req, res) => {
  res.json(await care.updateTokenStatus({ user: req.user, tokenId: req.params.id, status: req.body.status }));
});

// ---- ASHA / ANM --------------------------------------------------------------
router.get('/care/asha/households', ASHA, async (req, res) => {
  res.json(await care.ashaHouseholds({ ashaUserId: req.user.id }));
});

router.post('/care/asha/households/:familyId/claim', ASHA, validate(z.object({ familyId: s.uuid }), 'params'), async (req, res) => {
  const out = await care.claimHousehold({ ashaUserId: req.user.id, familyId: req.params.familyId });
  await audit({ req, action: 'CARE_HOUSEHOLD_CLAIM', entityType: 'care_family', entityId: out.id });
  res.json(out);
});

router.get('/care/asha/due', ASHA, async (req, res) => {
  res.json(await care.ashaDueList({ ashaUserId: req.user.id }));
});

router.post('/care/asha/visits', ASHA, validate(visitBody), async (req, res) => {
  const out = await care.recordVisit({ user: req.user, data: req.body });
  await audit({ req, action: 'CARE_ASHA_VISIT', entityType: 'asha_visit', entityId: out.visit.id, details: { referralAdvice: req.body.referralAdvice } });
  res.status(201).json(out);
});

router.post('/care/asha/visit-requests/:id/status', ASHA, validate(z.object({ id: s.uuid }), 'params'), validate(statusBody), async (req, res) => {
  res.json(await care.updateVisitRequest({ user: req.user, requestId: req.params.id, status: req.body.status }));
});

// ---- Referrals ---------------------------------------------------------------
router.post('/care/referrals', STAFF, validate(referralBody), async (req, res) => {
  const ref = await care.createReferral({ user: req.user, data: req.body });
  await audit({ req, action: 'CARE_REFERRAL_CREATE', entityType: 'care_referral', entityId: ref.id, details: { urgency: ref.urgency } });
  res.status(201).json(ref);
});

router.get('/care/referrals', STAFF, validate(z.object({ centre: s.uuid.optional(), status: z.enum(['PENDING', 'ACCEPTED', 'CLOSED', 'CANCELLED']).optional() }), 'query'), async (req, res) => {
  res.json(await care.listReferrals({ user: req.user, centreId: req.validQuery.centre ?? null, status: req.validQuery.status ?? null }));
});

router.post('/care/referrals/:id/close', STAFF, validate(z.object({ id: s.uuid }), 'params'), validate(closeBody), async (req, res) => {
  const out = await care.closeReferral({ user: req.user, referralId: req.params.id, outcome: req.body.outcome });
  await audit({ req, action: 'CARE_REFERRAL_CLOSE', entityType: 'care_referral', entityId: out.id });
  res.json(out);
});

module.exports = router;
