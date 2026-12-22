#!/usr/bin/env node
/**
 * Sample data for development & testing. All people, IDs and prices are FICTITIOUS.
 * Medicine prices are sample values, NOT official MRP / NPPA ceiling prices.
 * Refuses to run in production.
 */
const bcrypt = require('bcryptjs');
const config = require('../src/config');
const db = require('../src/db');
const { encryptField, lookupHash } = require('../src/lib/crypto');

const DEMO_PASSWORD = 'Demo@12345';
const d = (days) => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);

async function seed({ log = console.log } = {}) {
  if (config.isProd) throw new Error('Seeding is refused in production');
  const existing = await db.one('SELECT count(*)::int AS n FROM users');
  if (existing.n > 0) { log('Database already has users; skipping seed (use "npm run db:reset" to start fresh).'); return; }
  const hash = await bcrypt.hash(DEMO_PASSWORD, config.password.bcryptRounds);

  await db.tx(async (c) => {
    const q = async (sql, p) => (await c.query(sql, p)).rows[0];
    const pune = await q(`INSERT INTO districts (code, name, state, lgd_code) VALUES ('MH-PUNE','Pune','Maharashtra','521') RETURNING id`);
    const nashik = await q(`INSERT INTO districts (code, name, state, lgd_code) VALUES ('MH-NASHIK','Nashik','Maharashtra','516') RETURNING id`);

    const ph1 = await q(`INSERT INTO pharmacies (name, hfr_id, hfr_verified, drug_license_number, gstin, district_id, address, pincode, phone, ownership, accepts_pmjay)
      VALUES ('City Care Pharmacy','IN2710000001',true,'MH-PUN-20B-12345','27ABCDE1234F1Z5',$1,'12 FC Road, Shivajinagar, Pune','411005','02025550101','PRIVATE',true) RETURNING id`, [pune.id]);
    const ph2 = await q(`INSERT INTO pharmacies (name, hfr_id, hfr_verified, drug_license_number, gstin, district_id, address, pincode, phone, ownership, accepts_pmjay)
      VALUES ('Jan Aushadhi Kendra Hadapsar','IN2710000002',true,'MH-PUN-20B-22222','27PQRSX6789K1Z2',$1,'Near Bus Stand, Hadapsar, Pune','411028','02025550202','JAN_AUSHADHI_KENDRA',true) RETURNING id`, [pune.id]);
    const ph3 = await q(`INSERT INTO pharmacies (name, hfr_id, hfr_verified, drug_license_number, gstin, district_id, address, pincode, phone, ownership, accepts_pmjay)
      VALUES ('Godavari Medicals','IN2710000003',false,'MH-NSK-20B-33333','27LMNOP4321Q1Z9',$1,'College Road, Nashik','422005','02535550303','PRIVATE',false) RETURNING id`, [nashik.id]);

    const user = (mobile, name, role, district, pwd = true) => q(
      `INSERT INTO users (mobile, full_name, role, password_hash, district_id) VALUES ($1,$2,$3,$4,$5) RETURNING id`, [mobile, name, role, pwd ? hash : null, district]);

    // Citizens
    const cu1 = await user('9876500001', 'Asha Patil', 'citizen', pune.id, false);
    const cu2 = await user('9876500002', 'Ravi Kulkarni', 'citizen', pune.id, false);
    const pt1 = await q(`INSERT INTO patients (user_id, full_name, mobile, gender, date_of_birth, address, district_id, abha_number_enc, abha_number_hash, abha_number_masked, abha_address, abha_verified, abha_verified_at, pmjay_beneficiary_id, allergies)
      VALUES ($1,'Asha Patil','9876500001','F','1978-04-12','Kothrud, Pune',$2,$3,$4,'XX-XXXX-XXXX-0001','asha.patil@sbx',true,now(),'PMJAY-MH-000111','Penicillin') RETURNING id`,
    [cu1.id, pune.id, encryptField('91000000000001'), lookupHash('91000000000001')]);
    const pt2 = await q(`INSERT INTO patients (user_id, full_name, mobile, gender, date_of_birth, address, district_id) VALUES ($1,'Ravi Kulkarni','9876500002','M','1990-09-30','Aundh, Pune',$2) RETURNING id`, [cu2.id, pune.id]);

    // Doctors
    const du1 = await user('9876500011', 'Dr. Meera Joshi', 'doctor', pune.id);
    const doc1 = await q(`INSERT INTO doctors (user_id, hpr_id, registration_number, medical_council, specialization, facility_name, hpr_verified, verified_at)
      VALUES ($1,'71-0000-0000-0011','MMC-2009-11223','Maharashtra Medical Council','General Medicine','Pune Urban PHC',true,now()) RETURNING id`, [du1.id]);
    const du2 = await user('9876500012', 'Dr. Arjun Rao', 'doctor', pune.id);
    await q(`INSERT INTO doctors (user_id, hpr_id, registration_number, medical_council, specialization, hpr_verified) VALUES ($1,'71-0000-0000-0012','MMC-2018-55667','Maharashtra Medical Council','Paediatrics',false) RETURNING id`, [du2.id]);

    // Pharmacists
    const pu1 = await user('9876500021', 'Sunil Pawar', 'pharmacist', pune.id);
    await q(`INSERT INTO pharmacists (user_id, pharmacy_id, hpr_id, registration_number, pharmacy_council, registration_valid_until, registration_verified, verified_at, verification_source, can_dispense_restricted)
      VALUES ($1,$2,'71-0000-0000-0021','MSPC-123456','Maharashtra State Pharmacy Council',$3,true,now(),'HPR_MOCK',true) RETURNING id`, [pu1.id, ph1.id, d(700)]);
    const pu2 = await user('9876500022', 'Neha Shinde', 'pharmacist', pune.id);
    await q(`INSERT INTO pharmacists (user_id, pharmacy_id, registration_number, pharmacy_council, registration_valid_until, registration_verified, verified_at, verification_source, can_dispense_restricted)
      VALUES ($1,$2,'MSPC-654321','Maharashtra State Pharmacy Council',$3,true,now(),'MANUAL_OFFICER',false) RETURNING id`, [pu2.id, ph1.id, d(400)]);
    const pu3 = await user('9876500023', 'Kiran More', 'pharmacist', pune.id);
    await q(`INSERT INTO pharmacists (user_id, pharmacy_id, registration_number, pharmacy_council, registration_valid_until, registration_verified, verified_at, verification_source, can_dispense_restricted)
      VALUES ($1,$2,'MSPC-777888','Maharashtra State Pharmacy Council',$3,true,now(),'MANUAL_OFFICER',true) RETURNING id`, [pu3.id, ph2.id, d(500)]);
    const pu4 = await user('9876500024', 'Prakash Deshmukh', 'pharmacist', nashik.id);
    await q(`INSERT INTO pharmacists (user_id, pharmacy_id, registration_number, pharmacy_council, registration_valid_until, registration_verified, can_dispense_restricted)
      VALUES ($1,$2,'MSPC-999000','Maharashtra State Pharmacy Council',$3,false,false) RETURNING id`, [pu4.id, ph3.id, d(300)]);

    // District officers
    const ou1 = await user('9876500031', 'Anita Gaikwad (DHO Pune)', 'officer', pune.id);
    await q(`INSERT INTO district_officers (user_id, district_id, designation, employee_id) VALUES ($1,$2,'District Health Officer','MH-DHO-PUNE-01')`, [ou1.id, pune.id]);
    const ou2 = await user('9876500032', 'Vikas Jadhav (DHO Nashik)', 'officer', nashik.id);
    await q(`INSERT INTO district_officers (user_id, district_id, designation, employee_id) VALUES ($1,$2,'District Health Officer','MH-DHO-NSK-01')`, [ou2.id, nashik.id]);

    // Categories & medicines (SAMPLE prices)
    const cats = {};
    for (const [n, desc] of [['Analgesic','Pain & fever'],['Antibiotic','Anti-infectives'],['Antidiabetic','Diabetes'],['Antihypertensive','Blood pressure'],['Antihistamine','Allergy'],['Supplement','Vitamins & minerals'],['Rehydration','ORS'],['Anxiolytic','Restricted - Schedule H1/X']]) {
      cats[n] = (await q('INSERT INTO medicine_categories (name, description) VALUES ($1,$2) RETURNING id', [n, desc])).id;
    }
    const meds = {};
    const M = async (key, name, generic, cat, form, strength, schedule, mrp, gst, extra = {}) => {
      meds[key] = (await q(
        `INSERT INTO medicines (name, generic_name, category_id, dosage_form, strength, pack_size, manufacturer, hsn_code, gst_rate, schedule, mrp, ceiling_price, ceiling_source, is_jan_aushadhi, is_essential)
         VALUES ($1,$2,$3,$4,$5,$6,'Sample Pharma Ltd',$7,$8,$9,$10,$11,$12,$13,$14) RETURNING id`,
        [name, generic, cats[cat], form, strength, extra.pack || '10 tablets', extra.hsn || '3004', gst, schedule, mrp, extra.ceiling || null, extra.ceiling ? 'SAMPLE' : null, !!extra.ja, !!extra.nlem])).id;
    };
    await M('pcm', 'Paracetamol', 'Paracetamol', 'Analgesic', 'Tablet', '500 mg', 'OTC', 2.0, 12, { ceiling: 2.5, nlem: true });
    await M('amox', 'Amoxicillin', 'Amoxicillin', 'Antibiotic', 'Capsule', '500 mg', 'H', 8.5, 12, { ceiling: 9.0, nlem: true });
    await M('azi', 'Azithromycin', 'Azithromycin', 'Antibiotic', 'Tablet', '500 mg', 'H1', 22.0, 12, { nlem: true });
    await M('met', 'Metformin', 'Metformin Hydrochloride', 'Antidiabetic', 'Tablet', '500 mg', 'H', 1.8, 12, { ceiling: 2.0, nlem: true, ja: true });
    await M('aml', 'Amlodipine', 'Amlodipine Besylate', 'Antihypertensive', 'Tablet', '5 mg', 'H', 2.4, 12, { nlem: true, ja: true });
    await M('cet', 'Cetirizine', 'Cetirizine Hydrochloride', 'Antihistamine', 'Tablet', '10 mg', 'OTC', 1.5, 12);
    await M('ors', 'ORS Sachet', 'Oral Rehydration Salts', 'Rehydration', 'Powder', '21.8 g', 'OTC', 20.0, 12, { pack: '1 sachet', nlem: true });
    await M('vitd', 'Vitamin D3', 'Cholecalciferol', 'Supplement', 'Capsule', '60000 IU', 'OTC', 30.0, 18, { pack: '4 capsules' });
    await M('alp', 'Alprazolam', 'Alprazolam', 'Anxiolytic', 'Tablet', '0.25 mg', 'H1', 3.2, 12);
    await M('iron', 'Iron + Folic Acid', 'Ferrous Sulphate + Folic Acid', 'Supplement', 'Tablet', '100 mg + 0.5 mg', 'OTC', 0.6, 5, { nlem: true, ja: true });

    // Stock (expired batch included to prove it is never dispensed; two PCM batches to prove FEFO)
    const B = async (ph, med, batch, mfg, exp, qty, mrp, price) => q(
      `INSERT INTO stock_batches (pharmacy_id, medicine_id, batch_number, mfg_date, expiry_date, quantity_received, quantity_available, purchase_price, mrp, supplier_name, received_by)
       VALUES ($1,$2,$3,$4,$5,$6,$6,$7,$8,'Sample Distributors Pune',$9) RETURNING id`, [ph, meds[med], batch, mfg, exp, qty, price, mrp, pu1.id]);
    const stock = [
      [ph1.id, 'pcm', 'PCM-OLD-01', d(-600), d(-5), 40, 2.0, 1.2],      // EXPIRED
      [ph1.id, 'pcm', 'PCM-A-101', d(-300), d(45), 30, 2.0, 1.2],       // expires first
      [ph1.id, 'pcm', 'PCM-B-202', d(-100), d(400), 200, 2.0, 1.2],
      [ph1.id, 'amox', 'AMX-1001', d(-200), d(300), 100, 8.5, 5.5],
      [ph1.id, 'azi', 'AZI-2001', d(-150), d(250), 30, 22.0, 14.0],
      [ph1.id, 'met', 'MET-3001', d(-100), d(500), 300, 1.8, 0.9],
      [ph1.id, 'aml', 'AML-4001', d(-90), d(70), 8, 2.4, 1.2],          // low stock + expiring soon
      [ph1.id, 'cet', 'CET-5001', d(-60), d(600), 120, 1.5, 0.7],
      [ph1.id, 'ors', 'ORS-6001', d(-60), d(20), 15, 20.0, 12.0],       // expiring soon, low
      [ph1.id, 'alp', 'ALP-7001', d(-60), d(365), 50, 3.2, 1.6],
      [ph2.id, 'met', 'JA-MET-01', d(-60), d(500), 500, 1.8, 0.8],
      [ph2.id, 'aml', 'JA-AML-01', d(-60), d(500), 400, 2.4, 1.0],
      [ph2.id, 'iron', 'JA-IFA-01', d(-60), d(300), 1000, 0.6, 0.3],
      [ph2.id, 'pcm', 'JA-PCM-01', d(-60), d(200), 10, 2.0, 1.0],
      [ph3.id, 'pcm', 'GM-PCM-01', d(-60), d(300), 150, 2.0, 1.1],
      [ph3.id, 'amox', 'GM-AMX-01', d(-60), d(15), 5, 8.5, 5.0],
    ];
    for (const s of stock) {
      const b = await B(...s);
      await c.query(`INSERT INTO inventory_transactions (pharmacy_id, medicine_id, batch_id, txn_type, quantity, balance_after, reference_type, performed_by) VALUES ($1,$2,$3,'STOCK_IN',$4,$4,'seed',$5)`, [s[0], meds[s[1]], b.id, s[5], pu1.id]);
    }
    const L = (ph, med, min, re) => c.query('INSERT INTO stock_levels VALUES ($1,$2,$3,$4)', [ph, meds[med], min, re]);
    for (const [m, min, re] of [['pcm', 50, 200], ['amox', 30, 100], ['azi', 10, 30], ['met', 50, 200], ['aml', 20, 100], ['cet', 20, 50], ['ors', 25, 50], ['alp', 10, 20], ['vitd', 5, 20]]) await L(ph1.id, m, min, re);
    for (const [m, min, re] of [['met', 100, 300], ['aml', 100, 300], ['iron', 200, 500], ['pcm', 50, 200]]) await L(ph2.id, m, min, re);
    for (const [m, min, re] of [['pcm', 30, 100], ['amox', 20, 50]]) await L(ph3.id, m, min, re);

    // A sample e-prescription for Asha, already routed to City Care (SENT) with consent.
    const rx = await q(`INSERT INTO prescriptions (rx_number, patient_id, doctor_id, source, diagnosis, verification_status, verified_by, verified_at, valid_until, district_id, created_by)
      VALUES ('RX-${new Date().getFullYear()}-000900',$1,$2,'E_PRESCRIPTION','Fever with upper respiratory infection','VERIFIED',$3,now(),$4,$5,$3) RETURNING id`, [pt1.id, doc1.id, du1.id, d(30), pune.id]);
    await c.query(`INSERT INTO prescription_items (prescription_id, medicine_id, medicine_name, dosage, frequency, duration_days, quantity, instructions) VALUES
      ($1,$2,'Paracetamol 500 mg','1 tablet','1-1-1',5,15,'After food'), ($1,$3,'Amoxicillin 500 mg','1 capsule','1-0-1',5,10,'Complete the course')`, [rx.id, meds.pcm, meds.amox]);
    await c.query(`INSERT INTO patient_consents (patient_id, grantee_type, grantee_id, purpose, status, source, granted_at, expires_at) VALUES ($1,'PHARMACY',$2,'PRESCRIPTION_FULFILMENT','GRANTED','LOCAL',now(),now()+interval '90 days')`, [pt1.id, ph1.id]);
    await c.query(`INSERT INTO patient_consents (patient_id, grantee_type, grantee_id, purpose, status, source, granted_at, expires_at) VALUES ($1,'DOCTOR',$2,'HISTORY_VIEW','GRANTED','LOCAL',now(),now()+interval '180 days')`, [pt1.id, doc1.id]);
    const ord = await q(`INSERT INTO orders (order_number, prescription_id, patient_id, pharmacy_id, district_id, created_by) VALUES ('ORD-${new Date().getFullYear()}-000900',$1,$2,$3,$4,$5) RETURNING id`, [rx.id, pt1.id, ph1.id, pune.id, du1.id]);
    await c.query(`INSERT INTO order_status_history (order_id, to_status, changed_by, actor_role) VALUES ($1,'SENT',$2,'doctor')`, [ord.id, du1.id]);
    // A Nashik order (must never be visible to the Pune officer)
    const pt3 = await q(`INSERT INTO patients (full_name, mobile, district_id) VALUES ('Sanjay Nikam','9876500003',$1) RETURNING id`, [nashik.id]);
    const rx3 = await q(`INSERT INTO prescriptions (rx_number, patient_id, doctor_id, source, verification_status, valid_until, district_id, created_by) VALUES ('RX-${new Date().getFullYear()}-000901',$1,$2,'E_PRESCRIPTION','VERIFIED',$3,$4,$5) RETURNING id`, [pt3.id, doc1.id, d(30), nashik.id, du1.id]);
    await c.query(`INSERT INTO prescription_items (prescription_id, medicine_id, medicine_name, dosage, frequency, duration_days, quantity) VALUES ($1,$2,'Paracetamol 500 mg','1 tablet','1-0-1',3,6)`, [rx3.id, meds.pcm]);
    await c.query(`INSERT INTO orders (order_number, prescription_id, patient_id, pharmacy_id, district_id, created_by) VALUES ('ORD-${new Date().getFullYear()}-000901',$1,$2,$3,$4,$5)`, [rx3.id, pt3.id, ph3.id, nashik.id, du1.id]);
    await c.query(`INSERT INTO patient_consents (patient_id, grantee_type, grantee_id, purpose, status, source, granted_at, expires_at) VALUES ($1,'PHARMACY',$2,'PRESCRIPTION_FULFILMENT','GRANTED','CLINICIAN_ATTESTED',now(),now()+interval '90 days')`, [pt3.id, ph3.id]);
    void pt2;
  });
  log('Seed complete. Demo staff password: Demo@12345 (OTP shown on screen in demo mode).');
}

module.exports = { seed, DEMO_PASSWORD };

if (require.main === module) {
  seed().then(() => db.close()).catch(async (e) => { console.error('Seed failed:', e); await db.close(); process.exit(1); });
}
