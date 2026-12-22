/**
 * Dashboards, sales reports, district officer analytics, notifications.
 * District officers only ever see rows where district_id = their own district.
 */
const router = require('express').Router();
const db = require('../db');
const { requireRole } = require('../middleware/auth');
const { audit } = require('../lib/audit');
const { cache } = require('../lib/redis');
const { badRequest } = require('../lib/errors');

const dateRe = /^\d{4}-\d{2}-\d{2}$/;
const monthRe = /^\d{4}-\d{2}$/;

function toCsv(rows) {
  if (!rows.length) return 'No data\n';
  const cols = Object.keys(rows[0]);
  const esc = (v) => { const s = v === null || v === undefined ? '' : String(v); const safe = /^[=+\-@]/.test(s) ? `'${s}` : s; return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe; };
  return [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\n');
}

// ---------------------------------------------------------- Role dashboards
router.get('/dashboard', async (req, res) => {
  const u = req.user;
  if (u.role === 'citizen') {
    const r = await db.one(
      `SELECT (SELECT count(*) FROM prescriptions WHERE patient_id=$1 AND status='ACTIVE')::int AS active_prescriptions,
              (SELECT count(*) FROM orders WHERE patient_id=$1 AND status IN ('SENT','ACCEPTED','READY'))::int AS open_orders,
              (SELECT count(*) FROM orders WHERE patient_id=$1 AND status='DELIVERED')::int AS delivered_orders,
              (SELECT count(*) FROM refill_reminders WHERE patient_id=$1 AND status<>'DISMISSED' AND remind_on <= CURRENT_DATE + 7)::int AS upcoming_refills,
              (SELECT count(*) FROM patient_consents WHERE patient_id=$1 AND status='REQUESTED')::int AS pending_consents,
              (SELECT COALESCE(SUM(amount_payable-amount_paid),0) FROM bills WHERE patient_id=$1)::numeric AS amount_due`, [u.patientId]);
    return res.json(r);
  }
  if (u.role === 'doctor') {
    return res.json(await db.one(
      `SELECT (SELECT count(*) FROM prescriptions WHERE doctor_id=$1)::int AS total_prescriptions,
              (SELECT count(*) FROM prescriptions WHERE doctor_id=$1 AND created_at::date=CURRENT_DATE)::int AS today,
              (SELECT count(*) FROM orders o JOIN prescriptions rx ON rx.id=o.prescription_id WHERE rx.doctor_id=$1 AND o.status='DELIVERED')::int AS fulfilled,
              (SELECT count(*) FROM orders o JOIN prescriptions rx ON rx.id=o.prescription_id WHERE rx.doctor_id=$1 AND o.status IN ('SENT','ACCEPTED','READY'))::int AS in_progress,
              (SELECT count(*) FROM orders o JOIN prescriptions rx ON rx.id=o.prescription_id WHERE rx.doctor_id=$1 AND o.status='REJECTED')::int AS rejected`, [u.doctorId]));
  }
  if (u.role === 'pharmacist') {
    return res.json(await db.one(
      `SELECT (SELECT count(*) FROM orders WHERE pharmacy_id=$1 AND status='SENT')::int AS new_orders,
              (SELECT count(*) FROM orders WHERE pharmacy_id=$1 AND status IN ('ACCEPTED','READY'))::int AS in_progress,
              (SELECT count(*) FROM orders WHERE pharmacy_id=$1 AND status='DELIVERED' AND delivered_at::date=CURRENT_DATE)::int AS delivered_today,
              (SELECT COALESCE(SUM(total_amount),0) FROM bills WHERE pharmacy_id=$1 AND created_at::date=CURRENT_DATE)::numeric AS sales_today,
              (SELECT count(*) FROM stock_batches WHERE pharmacy_id=$1 AND quantity_available>0 AND written_off_at IS NULL AND expiry_date BETWEEN CURRENT_DATE+1 AND CURRENT_DATE+90)::int AS expiring_batches,
              (SELECT count(*) FROM stock_batches WHERE pharmacy_id=$1 AND quantity_available>0 AND written_off_at IS NULL AND expiry_date <= CURRENT_DATE)::int AS expired_batches,
              (SELECT count(*) FROM (SELECT sl.medicine_id FROM stock_levels sl LEFT JOIN stock_batches b ON b.medicine_id=sl.medicine_id AND b.pharmacy_id=sl.pharmacy_id AND b.expiry_date>CURRENT_DATE AND b.written_off_at IS NULL
                   WHERE sl.pharmacy_id=$1 GROUP BY sl.medicine_id, sl.min_stock_level HAVING COALESCE(SUM(b.quantity_available),0) <= sl.min_stock_level) x)::int AS low_stock,
              (SELECT count(*) FROM orders o JOIN prescriptions rx ON rx.id=o.prescription_id WHERE o.pharmacy_id=$1 AND rx.source='UPLOAD' AND rx.verification_status='PENDING' AND o.status IN ('SENT','ACCEPTED'))::int AS pending_verification`, [u.pharmacyId]));
  }
  if (u.role === 'officer') return res.json(await districtOverview(u.districtId));
  res.json({});
});

// ------------------------------------------------------------ Sales reports
router.get('/reports/sales/daily', requireRole('pharmacist'), async (req, res) => {
  const date = dateRe.test(req.query.date || '') ? req.query.date : new Date().toISOString().slice(0, 10);
  const pid = req.user.pharmacyId;
  const summary = await db.one(
    `SELECT count(*)::int AS invoices, COALESCE(SUM(total_amount),0)::numeric AS total, COALESCE(SUM(taxable_value),0)::numeric AS taxable,
            COALESCE(SUM(cgst_amount),0)::numeric AS cgst, COALESCE(SUM(sgst_amount),0)::numeric AS sgst, COALESCE(SUM(igst_amount),0)::numeric AS igst,
            COALESCE(SUM(amount_paid),0)::numeric AS collected
       FROM bills WHERE pharmacy_id=$1 AND created_at::date=$2::date`, [pid, date]);
  const byScheme = await db.many(`SELECT scheme, count(*)::int AS invoices, SUM(total_amount)::numeric AS total FROM bills WHERE pharmacy_id=$1 AND created_at::date=$2::date GROUP BY scheme`, [pid, date]);
  const byPayment = await db.many(`SELECT p.method, SUM(p.amount)::numeric AS amount FROM payments p JOIN bills b ON b.id=p.bill_id WHERE b.pharmacy_id=$1 AND p.created_at::date=$2::date GROUP BY p.method`, [pid, date]);
  const invoices = await db.many(`SELECT b.invoice_number, b.scheme, b.total_amount, b.payment_status, p.full_name AS patient FROM bills b JOIN patients p ON p.id=b.patient_id WHERE b.pharmacy_id=$1 AND b.created_at::date=$2::date ORDER BY b.created_at`, [pid, date]);
  if (req.query.format === 'csv') return res.type('text/csv').attachment(`daily-sales-${date}.csv`).send(toCsv(invoices));
  res.json({ date, summary, byScheme, byPayment, invoices });
});

router.get('/reports/sales/monthly', requireRole('pharmacist'), async (req, res) => {
  const month = monthRe.test(req.query.month || '') ? req.query.month : new Date().toISOString().slice(0, 7);
  const pid = req.user.pharmacyId;
  const days = await db.many(
    `SELECT to_char(created_at::date,'YYYY-MM-DD') AS day, count(*)::int AS invoices, SUM(total_amount)::numeric AS total, SUM(cgst_amount+sgst_amount+igst_amount)::numeric AS gst
       FROM bills WHERE pharmacy_id=$1 AND to_char(created_at,'YYYY-MM')=$2 GROUP BY 1 ORDER BY 1`, [pid, month]);
  const byScheme = await db.many(`SELECT scheme, count(*)::int AS invoices, SUM(total_amount)::numeric AS total FROM bills WHERE pharmacy_id=$1 AND to_char(created_at,'YYYY-MM')=$2 GROUP BY scheme`, [pid, month]);
  const topMedicines = await db.many(
    `SELECT bi.description AS medicine, SUM(bi.quantity)::int AS quantity, SUM(bi.line_total)::numeric AS amount FROM bill_items bi JOIN bills b ON b.id=bi.bill_id
      WHERE b.pharmacy_id=$1 AND to_char(b.created_at,'YYYY-MM')=$2 GROUP BY 1 ORDER BY 3 DESC LIMIT 10`, [pid, month]);
  if (req.query.format === 'csv') return res.type('text/csv').attachment(`monthly-sales-${month}.csv`).send(toCsv(days));
  res.json({ month, days, byScheme, topMedicines, total: days.reduce((s, d) => s + d.total, 0) });
});

/** Schedule H1 register (restricted medicines dispensed). */
router.get('/reports/schedule-h1-register', requireRole('pharmacist'), async (req, res) => {
  const rows = await db.many(
    `SELECT to_char(d.created_at,'YYYY-MM-DD HH24:MI') AS dispensed_at, m.name AS medicine, m.schedule, b.batch_number, d.quantity, p.full_name AS patient,
            COALESCE(du.full_name, 'Uploaded Rx') AS prescriber, rx.rx_number, u.full_name AS pharmacist
       FROM dispensed_items d JOIN medicines m ON m.id=d.medicine_id JOIN stock_batches b ON b.id=d.batch_id JOIN orders o ON o.id=d.order_id
       JOIN patients p ON p.id=o.patient_id JOIN prescriptions rx ON rx.id=o.prescription_id LEFT JOIN doctors dr ON dr.id=rx.doctor_id
       LEFT JOIN users du ON du.id=dr.user_id JOIN users u ON u.id=d.dispensed_by
      WHERE o.pharmacy_id=$1 AND m.schedule IN ('H1','X') ORDER BY d.created_at DESC LIMIT 500`, [req.user.pharmacyId]);
  if (req.query.format === 'csv') return res.type('text/csv').attachment('schedule-h1-register.csv').send(toCsv(rows));
  res.json(rows);
});

// ---------------------------------------------------------- District officer
async function districtOverview(districtId) {
  return cache.wrap(`district:${districtId}:overview`, 60, async () => {
    const totals = await db.one(
      `SELECT (SELECT count(*) FROM pharmacies WHERE district_id=$1 AND is_active)::int AS pharmacies,
              (SELECT count(*) FROM orders WHERE district_id=$1)::int AS total_orders,
              (SELECT count(*) FROM orders WHERE district_id=$1 AND status='DELIVERED')::int AS delivered,
              (SELECT count(*) FROM orders WHERE district_id=$1 AND status='REJECTED')::int AS rejected,
              (SELECT count(*) FROM orders WHERE district_id=$1 AND status IN ('SENT','ACCEPTED','READY'))::int AS open_orders,
              (SELECT COALESCE(SUM(total_amount),0) FROM bills WHERE district_id=$1)::numeric AS total_billed`, [districtId]);
    const closed = totals.delivered + totals.rejected;
    totals.fill_rate = closed ? Math.round((totals.delivered / closed) * 1000) / 10 : null;
    const byStatus = await db.many('SELECT status, count(*)::int AS n FROM orders WHERE district_id=$1 GROUP BY status ORDER BY status', [districtId]);
    const schemes = await db.many('SELECT scheme, count(*)::int AS invoices, SUM(total_amount)::numeric AS amount FROM bills WHERE district_id=$1 GROUP BY scheme', [districtId]);
    const shortages = await shortageRows(districtId);
    return { ...totals, byStatus, schemes, shortageCount: shortages.length };
  });
}

async function shortageRows(districtId) {
  return db.many(
    `SELECT ph.name AS pharmacy, m.name AS medicine, sl.min_stock_level,
            COALESCE(SUM(b.quantity_available) FILTER (WHERE b.expiry_date > CURRENT_DATE AND b.written_off_at IS NULL),0)::int AS available
       FROM stock_levels sl JOIN pharmacies ph ON ph.id=sl.pharmacy_id JOIN medicines m ON m.id=sl.medicine_id
       LEFT JOIN stock_batches b ON b.pharmacy_id=sl.pharmacy_id AND b.medicine_id=sl.medicine_id
      WHERE ph.district_id=$1 GROUP BY ph.name, m.name, sl.min_stock_level
     HAVING COALESCE(SUM(b.quantity_available) FILTER (WHERE b.expiry_date > CURRENT_DATE AND b.written_off_at IS NULL),0) <= sl.min_stock_level
      ORDER BY available, ph.name`, [districtId]);
}

const officer = requireRole('officer');

router.get('/district/overview', officer, async (req, res) => res.json(await districtOverview(req.user.districtId)));

router.get('/district/pharmacies', officer, async (req, res) => {
  res.json(await db.many(
    `SELECT ph.id, ph.name, ph.ownership, ph.hfr_verified, ph.accepts_pmjay,
            count(o.id)::int AS orders, count(o.id) FILTER (WHERE o.status='DELIVERED')::int AS delivered,
            count(o.id) FILTER (WHERE o.status='REJECTED')::int AS rejected,
            count(o.id) FILTER (WHERE o.status IN ('SENT','ACCEPTED','READY'))::int AS open,
            ROUND(AVG(EXTRACT(EPOCH FROM (o.delivered_at - o.created_at))/3600) FILTER (WHERE o.status='DELIVERED')::numeric, 1) AS avg_hours_to_deliver,
            CASE WHEN count(o.id) FILTER (WHERE o.status IN ('DELIVERED','REJECTED')) > 0
                 THEN ROUND(100.0 * count(o.id) FILTER (WHERE o.status='DELIVERED') / count(o.id) FILTER (WHERE o.status IN ('DELIVERED','REJECTED')), 1) END AS fill_rate
       FROM pharmacies ph LEFT JOIN orders o ON o.pharmacy_id=ph.id
      WHERE ph.district_id=$1 GROUP BY ph.id ORDER BY ph.name`, [req.user.districtId]));
});

router.get('/district/availability', officer, async (req, res) => {
  res.json(await db.many(
    `SELECT m.name AS medicine, m.schedule, m.is_essential,
            COALESCE(SUM(b.quantity_available) FILTER (WHERE b.expiry_date > CURRENT_DATE AND b.written_off_at IS NULL),0)::int AS total_available,
            count(DISTINCT b.pharmacy_id) FILTER (WHERE b.quantity_available>0 AND b.expiry_date > CURRENT_DATE AND b.written_off_at IS NULL)::int AS pharmacies_stocking,
            (SELECT count(*) FROM pharmacies WHERE district_id=$1 AND is_active)::int AS pharmacies_total
       FROM medicines m LEFT JOIN stock_batches b ON b.medicine_id=m.id AND b.pharmacy_id IN (SELECT id FROM pharmacies WHERE district_id=$1)
      WHERE m.is_active GROUP BY m.id ORDER BY m.name`, [req.user.districtId]));
});

router.get('/district/shortages', officer, async (req, res) => res.json(await shortageRows(req.user.districtId)));

router.get('/district/fulfilment', officer, async (req, res) => {
  res.json(await db.many(
    `SELECT to_char(date_trunc('day', created_at),'YYYY-MM-DD') AS day, count(*)::int AS orders,
            count(*) FILTER (WHERE status='DELIVERED')::int AS delivered, count(*) FILTER (WHERE status='REJECTED')::int AS rejected
       FROM orders WHERE district_id=$1 AND created_at > now() - interval '30 days' GROUP BY 1 ORDER BY 1`, [req.user.districtId]));
});

router.get('/district/schemes', officer, async (req, res) => {
  res.json(await db.many(
    `SELECT b.scheme, COALESCE(b.scheme_name, b.scheme) AS scheme_name, bi.description AS medicine, SUM(bi.quantity)::int AS quantity, SUM(bi.line_total)::numeric AS amount
       FROM bills b JOIN bill_items bi ON bi.bill_id=b.id WHERE b.district_id=$1 GROUP BY 1,2,3 ORDER BY 1, 5 DESC`, [req.user.districtId]));
});

router.get('/district/reports/:type', officer, async (req, res) => {
  const d = req.user.districtId;
  const sets = {
    pharmacies: () => db.many(`SELECT ph.name, ph.ownership, count(o.id)::int AS orders, count(o.id) FILTER (WHERE o.status='DELIVERED')::int AS delivered, count(o.id) FILTER (WHERE o.status='REJECTED')::int AS rejected FROM pharmacies ph LEFT JOIN orders o ON o.pharmacy_id=ph.id WHERE ph.district_id=$1 GROUP BY ph.id ORDER BY ph.name`, [d]),
    shortages: () => shortageRows(d),
    schemes: () => db.many(`SELECT scheme, count(*)::int AS invoices, SUM(total_amount)::numeric AS amount FROM bills WHERE district_id=$1 GROUP BY scheme`, [d]),
    orders: () => db.many(`SELECT o.order_number, o.status, ph.name AS pharmacy, to_char(o.created_at,'YYYY-MM-DD') AS created, o.rejection_reason FROM orders o JOIN pharmacies ph ON ph.id=o.pharmacy_id WHERE o.district_id=$1 ORDER BY o.created_at DESC`, [d]),
  };
  if (!sets[req.params.type]) throw badRequest(`Report type must be one of: ${Object.keys(sets).join(', ')}`);
  const rows = await sets[req.params.type]();
  await audit({ req, action: 'DISTRICT_REPORT_DOWNLOADED', entityType: 'report', entityId: req.params.type });
  res.type('text/csv').attachment(`district-${req.params.type}-${new Date().toISOString().slice(0, 10)}.csv`).send(toCsv(rows));
});

router.get('/district/audit', officer, async (req, res) => {
  res.json(await db.many(`SELECT a.id, a.action, a.entity_type, a.entity_id, a.actor_role, u.full_name AS actor, a.occurred_at FROM audit_logs a LEFT JOIN users u ON u.id=a.actor_user_id WHERE a.district_id=$1 ORDER BY a.id DESC LIMIT 200`, [req.user.districtId]));
});

// ------------------------------------------------------------- Notifications
router.get('/notifications', async (req, res) => {
  res.json(await db.many(`SELECT id, channel, template_key, body, status, created_at, read_at FROM notifications WHERE user_id=$1 AND channel='IN_APP' ORDER BY created_at DESC LIMIT 100`, [req.user.id]));
});
router.post('/notifications/read-all', async (req, res) => {
  await db.query('UPDATE notifications SET read_at=now() WHERE user_id=$1 AND read_at IS NULL', [req.user.id]);
  res.json({ ok: true });
});
router.get('/reminders', requireRole('citizen'), async (req, res) => {
  res.json(await db.many(
    `SELECT r.id, r.remind_on, r.status, r.refills_remaining, pi.medicine_name, pi.dosage, pi.frequency, o.order_number, ph.name AS pharmacy, ph.id AS pharmacy_id, o.prescription_id
       FROM refill_reminders r JOIN prescription_items pi ON pi.id=r.prescription_item_id JOIN orders o ON o.id=r.order_id JOIN pharmacies ph ON ph.id=o.pharmacy_id
      WHERE r.patient_id=$1 AND r.status<>'DISMISSED' ORDER BY r.remind_on`, [req.user.patientId]));
});
router.post('/reminders/:id/dismiss', requireRole('citizen'), async (req, res) => {
  await db.query(`UPDATE refill_reminders SET status='DISMISSED' WHERE id=$1 AND patient_id=$2`, [req.params.id, req.user.patientId]);
  res.json({ ok: true });
});

module.exports = router;
module.exports.districtOverview = districtOverview;
module.exports.shortageRows = shortageRows;
