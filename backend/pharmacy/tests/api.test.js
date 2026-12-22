/**
 * End-to-end API tests against a real PostgreSQL database.
 * WARNING: resets the database pointed to by DATABASE_URL. Use a dev/test database only.
 *   npm test
 */
process.env.NODE_ENV = 'test';
process.env.JOBS_ENABLED = 'false';
const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const app = require('../src/app');
const db = require('../src/db');
const { migrate } = require('../scripts/migrate');
const { seed } = require('../scripts/seed');
const { jobs } = require('../src/jobs');

const tokens = {};
const api = (role) => ({
  get: (u) => request(app).get(`/api${u}`).set('Authorization', `Bearer ${tokens[role]}`),
  post: (u, body) => request(app).post(`/api${u}`).set('Authorization', `Bearer ${tokens[role]}`).send(body || {}),
});

async function staffLogin(mobile) {
  const r1 = await request(app).post('/api/auth/staff/login').send({ mobile, password: 'Demo@12345' });
  assert.equal(r1.status, 200, JSON.stringify(r1.body));
  const r2 = await request(app).post('/api/auth/staff/verify-otp').send({ ticket: r1.body.ticket, otp: r1.body.devOtp });
  assert.equal(r2.status, 200, JSON.stringify(r2.body));
  return r2.body.token;
}

test.before(async () => {
  await migrate({ reset: true, log: () => {} });
  await seed({ log: () => {} });
});
test.after(async () => { await db.close(); });

test('auth: citizen OTP login, staff password+OTP, lockout & wrong OTP', async () => {
  const r1 = await request(app).post('/api/auth/citizen/request-otp').send({ mobile: '9876500001' });
  assert.equal(r1.status, 200);
  assert.match(r1.body.devOtp, /^\d{6}$/);
  const bad = await request(app).post('/api/auth/citizen/verify-otp').send({ mobile: '9876500001', otp: r1.body.devOtp === '000000' ? '111111' : '000000' });
  assert.equal(bad.status, 401);
  const r2 = await request(app).post('/api/auth/citizen/verify-otp').send({ mobile: '9876500001', otp: r1.body.devOtp });
  assert.equal(r2.status, 200);
  assert.equal(r2.body.user.role, 'citizen');
  tokens.citizen = r2.body.token;
  // OTP cannot be reused
  const reuse = await request(app).post('/api/auth/citizen/verify-otp').send({ mobile: '9876500001', otp: r1.body.devOtp });
  assert.equal(reuse.status, 401);

  const wrongPw = await request(app).post('/api/auth/staff/login').send({ mobile: '9876500011', password: 'wrong' });
  assert.equal(wrongPw.status, 401);
  const citizenAsStaff = await request(app).post('/api/auth/staff/login').send({ mobile: '9876500001', password: 'x' });
  assert.equal(citizenAsStaff.status, 401);

  tokens.doctor = await staffLogin('9876500011');
  tokens.unverifiedDoctor = await staffLogin('9876500012');
  tokens.pharmacist = await staffLogin('9876500021');       // restricted-authorised
  tokens.pharmacist2 = await staffLogin('9876500022');      // NOT authorised for H1/X
  tokens.nashikPharmacist = await staffLogin('9876500024'); // unverified registration
  tokens.officer = await staffLogin('9876500031');          // Pune
  tokens.nashikOfficer = await staffLogin('9876500032');

  const unauth = await request(app).get('/api/orders');
  assert.equal(unauth.status, 401);
});

test('auth: OTP rate limiting per mobile', async () => {
  let last;
  for (let i = 0; i < 4; i++) last = await request(app).post('/api/auth/citizen/request-otp').send({ mobile: '9876500099' });
  assert.equal(last.status, 429);
});

test('RBAC: roles only reach permitted endpoints', async () => {
  assert.equal((await api('citizen').get('/inventory/batches')).status, 403);
  assert.equal((await api('doctor').post('/inventory/stock-in', {})).status, 403);
  assert.equal((await api('pharmacist').get('/district/overview')).status, 403);
  assert.equal((await api('officer').post('/prescriptions', {})).status, 403);
  assert.equal((await api('citizen').post('/bills', {})).status, 403);
});

let rxId; let orderId; let pharmacyId; let medIds;
test('doctor: create e-prescription and route to pharmacy with consent', async () => {
  const meds = (await api('doctor').get('/meta/medicines')).body;
  medIds = Object.fromEntries(meds.map((m) => [m.name, m.id]));
  const ph = (await api('doctor').get('/meta/pharmacies')).body;
  pharmacyId = ph.find((p) => p.name === 'City Care Pharmacy').id;
  const patients = (await api('doctor').get('/patients/search?mobile=9876500002')).body;
  assert.equal(patients.length, 1);
  const r = await api('doctor').post('/prescriptions', {
    patientId: patients[0].id, diagnosis: 'Fever',
    items: [{ medicineId: medIds.Paracetamol, medicineName: 'Paracetamol 500 mg', dosage: '1 tab', frequency: '1-1-1', durationDays: 15, quantity: 45 }],
  });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  rxId = r.body.id;
  const noConsent = await api('doctor').post('/orders', { prescriptionId: rxId, pharmacyId });
  assert.equal(noConsent.status, 403);
  assert.equal(noConsent.body.error.code, 'CONSENT_REQUIRED');
  const o = await api('doctor').post('/orders', { prescriptionId: rxId, pharmacyId, patientConsent: true });
  assert.equal(o.status, 201, JSON.stringify(o.body));
  assert.equal(o.body.status, 'SENT');
  orderId = o.body.id;
  const dup = await api('doctor').post('/orders', { prescriptionId: rxId, pharmacyId, patientConsent: true });
  assert.equal(dup.status, 409);
});

test('workflow + FEFO: expired stock never dispensed, earliest expiry first', async () => {
  // Pharmacist of another pharmacy cannot act on it
  assert.equal((await api('nashikPharmacist').post(`/orders/${orderId}/status`, { status: 'ACCEPTED' })).status, 403);
  // Cannot skip states
  assert.equal((await api('pharmacist').post(`/orders/${orderId}/status`, { status: 'DELIVERED' })).status, 409);
  const acc = await api('pharmacist').post(`/orders/${orderId}/status`, { status: 'ACCEPTED' });
  assert.equal(acc.status, 200, JSON.stringify(acc.body));
  const ready = await api('pharmacist').post(`/orders/${orderId}/status`, { status: 'READY' });
  assert.equal(ready.status, 200, JSON.stringify(ready.body));
  // 45 units: batch PCM-A-101 (30, earliest valid) then PCM-B-202 (15). PCM-OLD-01 is expired.
  const batches = ready.body.dispensed.map((d) => [d.batchNumber, d.quantity]);
  assert.deepEqual(batches, [['PCM-A-101', 30], ['PCM-B-202', 15]]);
  assert.ok(!batches.some(([b]) => b === 'PCM-OLD-01'));
  const inv = (await api('pharmacist').get('/inventory/batches?q=PCM')).body;
  assert.equal(inv.find((b) => b.batch_number === 'PCM-OLD-01').quantity_available, 40);
  assert.equal(inv.find((b) => b.batch_number === 'PCM-A-101').quantity_available, 0);
  assert.equal(inv.find((b) => b.batch_number === 'PCM-B-202').quantity_available, 185);
  // Invoice with GST breakdown
  const bill = await api('pharmacist').post('/bills', { orderId, scheme: 'RETAIL' });
  assert.equal(bill.status, 201, JSON.stringify(bill.body));
  assert.equal(bill.body.total_amount, 90);
  assert.equal(Math.round((bill.body.taxable_value + bill.body.cgst_amount + bill.body.sgst_amount) * 100) / 100, 90);
  const pdf = await api('pharmacist').get(`/bills/${bill.body.id}/pdf`);
  assert.equal(pdf.status, 200);
  assert.equal(pdf.headers['content-type'], 'application/pdf');
  const pay = await api('pharmacist').post(`/bills/${bill.body.id}/payments`, { amount: 90, method: 'UPI' });
  assert.equal(pay.body.payment_status, 'PAID');
  const del = await api('pharmacist').post(`/orders/${orderId}/status`, { status: 'DELIVERED' });
  assert.equal(del.status, 200);
  const detail = await api('doctor').get(`/orders/${orderId}`);
  assert.deepEqual(detail.body.history.map((h) => h.to_status), ['SENT', 'ACCEPTED', 'READY', 'DELIVERED']);
});

test('FEFO: insufficient unexpired stock blocks acceptance (expired units do not count)', async () => {
  // City Care has 185 valid PCM (+40 expired). Ask for 200.
  const patients = (await api('doctor').get('/patients/search?mobile=9876500002')).body;
  const rx = await api('doctor').post('/prescriptions', { patientId: patients[0].id, items: [{ medicineId: medIds.Paracetamol, medicineName: 'Paracetamol', dosage: '1', frequency: '1-1-1', durationDays: 60, quantity: 200 }] });
  const o = await api('doctor').post('/orders', { prescriptionId: rx.body.id, pharmacyId, patientConsent: true });
  const acc = await api('pharmacist').post(`/orders/${o.body.id}/status`, { status: 'ACCEPTED' });
  assert.equal(acc.status, 409);
  assert.equal(acc.body.error.details.shortages[0].available, 185);
  const rej = await api('pharmacist').post(`/orders/${o.body.id}/status`, { status: 'REJECTED' });
  assert.equal(rej.status, 400); // reason required
  const rej2 = await api('pharmacist').post(`/orders/${o.body.id}/status`, { status: 'REJECTED', reason: 'Insufficient stock' });
  assert.equal(rej2.body.status, 'REJECTED');
});

test('Schedule H1: only authorised pharmacist can dispense; unverified doctor blocked', async () => {
  const patients = (await api('doctor').get('/patients/search?mobile=9876500002')).body;
  const mk = async (who) => {
    const rx = await api(who).post('/prescriptions', { patientId: patients[0].id, items: [{ medicineId: medIds.Azithromycin, medicineName: 'Azithromycin 500', dosage: '1', frequency: '1-0-0', durationDays: 3, quantity: 3 }] });
    const o = await api(who).post('/orders', { prescriptionId: rx.body.id, pharmacyId, patientConsent: true });
    assert.equal(o.status, 201, JSON.stringify(o.body));
    return o.body.id;
  };
  const id1 = await mk('doctor');
  assert.equal((await api('pharmacist2').post(`/orders/${id1}/status`, { status: 'ACCEPTED' })).status, 200);
  const blocked = await api('pharmacist2').post(`/orders/${id1}/status`, { status: 'READY' });
  assert.equal(blocked.status, 403);
  assert.match(blocked.body.error.message, /Schedule H1/);
  const ok = await api('pharmacist').post(`/orders/${id1}/status`, { status: 'READY' });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  const reg = (await api('pharmacist').get('/reports/schedule-h1-register')).body;
  assert.ok(reg.some((r) => r.medicine === 'Azithromycin'));
  // Unverified (HPR) doctor's prescription for a scheduled drug cannot be dispensed
  const id2 = await mk('unverifiedDoctor');
  await api('pharmacist').post(`/orders/${id2}/status`, { status: 'ACCEPTED' });
  const r2 = await api('pharmacist').post(`/orders/${id2}/status`, { status: 'READY' });
  assert.equal(r2.status, 403);
  assert.match(r2.body.error.message, /verified doctor/);
  // READY -> CANCELLED returns stock
  const before = (await api('pharmacist').get('/inventory/batches?q=AZI')).body[0].quantity_available;
  const cancel = await api('pharmacist').post(`/orders/${id1}/status`, { status: 'CANCELLED', reason: 'Patient did not collect' });
  assert.equal(cancel.status, 200);
  const after = (await api('pharmacist').get('/inventory/batches?q=AZI')).body[0].quantity_available;
  assert.equal(after, before + 3);
});

test('citizen: upload prescription, submit to pharmacy, pharmacist verifies, citizen cancels; consent revoke blocks access', async () => {
  const png = Buffer.from('89504E470D0A1A0A0000000D49484452000000010000000108060000001F15C4890000000D4944415478DA6300010000050001', 'hex');
  const up = await api('citizen').post('/prescriptions/upload', { fileName: 'rx.png', mimeType: 'image/png', dataBase64: png.toString('base64'), doctorName: 'Dr. Local' });
  assert.equal(up.status, 201, JSON.stringify(up.body));
  const fake = await api('citizen').post('/prescriptions/upload', { fileName: 'x.pdf', mimeType: 'application/pdf', dataBase64: Buffer.from('not a pdf').toString('base64') });
  assert.equal(fake.status, 400);
  const o = await api('citizen').post('/orders', { prescriptionId: up.body.id, pharmacyId });
  assert.equal(o.status, 201, JSON.stringify(o.body));
  const file = await api('pharmacist').get(`/prescriptions/${up.body.id}/file`);
  assert.equal(file.status, 200);
  assert.ok(Buffer.compare(file.body, png) === 0, 'decrypted file matches upload');
  const v = await api('pharmacist').post(`/prescriptions/${up.body.id}/verify`, { decision: 'VERIFIED', items: [{ medicineId: medIds.Cetirizine, medicineName: 'Cetirizine 10mg', dosage: '1', frequency: '0-0-1', durationDays: 5, quantity: 5 }] });
  assert.equal(v.status, 200, JSON.stringify(v.body));
  // Citizen revokes pharmacy consent -> pharmacist loses access
  const consents = (await api('citizen').get('/consents')).body;
  const c = consents.find((x) => x.grantee_type === 'PHARMACY' && x.grantee_id === pharmacyId && x.status === 'GRANTED');
  assert.equal((await api('citizen').post(`/consents/${c.id}/revoke`)).body.status, 'REVOKED');
  const denied = await api('pharmacist').get(`/prescriptions/${up.body.id}`);
  assert.equal(denied.status, 403);
  const acc = await api('pharmacist').post(`/orders/${o.body.id}/status`, { status: 'ACCEPTED' });
  assert.equal(acc.body.error.code, 'CONSENT_REQUIRED');
  const cancel = await api('citizen').post(`/orders/${o.body.id}/status`, { status: 'CANCELLED', reason: 'Bought elsewhere' });
  assert.equal(cancel.body.status, 'CANCELLED');
});

test('doctor history view requires patient consent', async () => {
  const p2 = (await api('doctor').get('/patients/search?mobile=9876500002')).body[0];
  const r = await api('doctor').get(`/patients/${p2.id}/history`);
  assert.equal(r.status, 403);
  const req = await api('doctor').post('/consents/request', { patientId: p2.id });
  assert.equal(req.status, 201);
  const p1 = (await api('doctor').get('/patients/search?mobile=9876500001')).body[0];
  const ok = await api('doctor').get(`/patients/${p1.id}/history`); // seeded consent
  assert.equal(ok.status, 200);
});

test('district isolation: officers only see their own district', async () => {
  const pune = (await api('officer').get('/orders')).body;
  const nashik = (await api('nashikOfficer').get('/orders')).body;
  assert.ok(pune.length > 0 && nashik.length > 0);
  assert.ok(pune.every((o) => o.district === 'Pune'));
  assert.ok(nashik.every((o) => o.district === 'Nashik'));
  assert.ok(!pune.some((o) => nashik.find((n) => n.id === o.id)));
  const nOrder = nashik[0].id;
  assert.equal((await api('officer').get(`/orders/${nOrder}`)).status, 404);
  const ph = (await api('officer').get('/district/pharmacies')).body;
  assert.ok(ph.every((p) => p.name !== 'Godavari Medicals'));
  const ov = (await api('officer').get('/district/overview')).body;
  assert.ok(ov.fill_rate !== undefined);
  const csv = await api('officer').get('/district/reports/orders');
  assert.equal(csv.status, 200);
  assert.ok(!csv.text.includes('Godavari'));
});

test('unverified pharmacist cannot dispense; PM-JAY claim stays mock/pending', async () => {
  const list = (await api('nashikPharmacist').get('/orders')).body;
  const id = list[0].id;
  await api('nashikPharmacist').post(`/orders/${id}/status`, { status: 'ACCEPTED' });
  const r = await api('nashikPharmacist').post(`/orders/${id}/status`, { status: 'READY' });
  assert.equal(r.status, 403);
  assert.match(r.body.error.message, /registration is not verified/);
  // PM-JAY: seeded order for Asha (beneficiary on file) -> dispense -> PM-JAY bill -> mock claim
  const seeded = (await api('pharmacist').get('/orders?status=SENT')).body.find((o) => o.patient_name === 'Asha Patil');
  // Consent was revoked in an earlier test: accepting must fail until the patient re-grants it.
  assert.equal((await api('pharmacist').post(`/orders/${seeded.id}/status`, { status: 'ACCEPTED' })).body.error.code, 'CONSENT_REQUIRED');
  assert.equal((await api('citizen').post('/consents', { granteeType: 'PHARMACY', granteeId: pharmacyId, purpose: 'PRESCRIPTION_FULFILMENT' })).status, 201);
  assert.equal((await api('pharmacist').post(`/orders/${seeded.id}/status`, { status: 'ACCEPTED' })).status, 200);
  const rd = await api('pharmacist').post(`/orders/${seeded.id}/status`, { status: 'READY' });
  assert.equal(rd.status, 200, JSON.stringify(rd.body));
  const bill = await api('pharmacist').post('/bills', { orderId: seeded.id, scheme: 'PMJAY' });
  assert.equal(bill.status, 201, JSON.stringify(bill.body));
  assert.equal(bill.body.amount_payable, 0);
  assert.equal(bill.body.claim_status, 'PREPARED');
  const claim = await api('pharmacist').post(`/bills/${bill.body.id}/claim`);
  assert.equal(claim.body.mock, true);
  assert.match(claim.body.claimReference, /^MOCK-CLM-/);
});

test('offline sync: idempotency key replays without duplicating', async () => {
  const patients = (await api('doctor').get('/patients/search?mobile=9876500002')).body;
  const body = { patientId: patients[0].id, items: [{ medicineId: medIds.Cetirizine, medicineName: 'Cetirizine', dosage: '1', frequency: '0-0-1', durationDays: 3, quantity: 3 }] };
  const key = 'offline-test-key-0001';
  const a = await api('doctor').post('/prescriptions', body).set('Idempotency-Key', key);
  const b = await api('doctor').post('/prescriptions', body).set('Idempotency-Key', key);
  assert.equal(a.status, 201);
  assert.equal(b.status, 201);
  assert.equal(b.headers['idempotent-replay'], 'true');
  assert.equal(a.body.id, b.body.id);
  const c = await api('doctor').post('/prescriptions', { ...body, diagnosis: 'changed' }).set('Idempotency-Key', key);
  assert.equal(c.status, 409);
});

test('audit log is append-only and hash-chained', async () => {
  const n = await db.one('SELECT count(*)::int AS n FROM audit_logs');
  assert.ok(n.n > 10);
  await assert.rejects(db.query('UPDATE audit_logs SET action=$1', ['TAMPER']), /append-only/);
  await assert.rejects(db.query('DELETE FROM audit_logs'), /append-only/);
  const broken = await db.one(`SELECT count(*)::int AS n FROM audit_logs a JOIN audit_logs b ON b.id = (SELECT max(id) FROM audit_logs WHERE id < a.id) WHERE a.prev_hash <> b.hash`);
  assert.equal(broken.n, 0);
});

test('jobs: expiry/low-stock alerts, notification dispatch, SHR consent gating', async () => {
  const e = await jobs.expiryAlerts();
  assert.ok(e.alerts > 0);
  const l = await jobs.lowStockAlerts();
  assert.ok(l.alerts > 0);
  const d = await jobs.dispatchNotifications();
  assert.ok(d.sent > 0);
  const out = await db.one(`SELECT status FROM interop_outbox WHERE target='SHR' LIMIT 1`);
  assert.equal(out.status, 'BLOCKED_NO_CONSENT');
});

test('interop: e-Consultation prescription intake and HMIS summary', async () => {
  const payload = { externalRef: 'ECONS-123', patient: { mobile: '9876500002', name: 'Ravi Kulkarni' }, doctor: { hprId: '71-0000-0000-0011' }, items: [{ medicineName: 'Paracetamol', dosage: '1', frequency: '1-0-1', durationDays: 3, quantity: 6 }] };
  const r = await request(app).post('/api/interop/econsultation/prescriptions').set('X-Api-Key', 'dev-interop-key').send(payload);
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const again = await request(app).post('/api/interop/econsultation/prescriptions').set('X-Api-Key', 'dev-interop-key').send(payload);
  assert.equal(again.body.duplicate, true);
  assert.equal((await request(app).post('/api/interop/econsultation/prescriptions').send(payload)).status, 401);
  const h = await request(app).get('/api/interop/hmis/districts/MH-PUNE/summary').set('X-Api-Key', 'dev-interop-key');
  assert.equal(h.status, 200);
  assert.ok(Array.isArray(h.body.shortages));
});
