/**
 * Scheduled background jobs.
 *  - With REDIS_URL: BullMQ repeatable jobs (one worker processes each run, safe across instances).
 *  - Without Redis (local dev): in-process timers.
 */
const config = require('../config');
const db = require('../db');
const notifications = require('../services/notificationService');
const { shr } = require('../integrations');

const jobs = {
  /** Send queued SMS notifications (retry with backoff). */
  async dispatchNotifications() { return notifications.dispatchQueued(); },

  /** Daily: alert pharmacists about batches expiring within EXPIRY_ALERT_DAYS. */
  async expiryAlerts() {
    const rows = await db.many(
      `SELECT b.id, b.batch_number, b.expiry_date, b.quantity_available, m.name, ps.user_id, u.mobile
         FROM stock_batches b JOIN medicines m ON m.id=b.medicine_id JOIN pharmacists ps ON ps.pharmacy_id=b.pharmacy_id JOIN users u ON u.id=ps.user_id
        WHERE b.quantity_available>0 AND b.written_off_at IS NULL AND b.expiry_date <= CURRENT_DATE + $1::int`, [config.jobs.expiryAlertDays]);
    const week = new Date().toISOString().slice(0, 10);
    for (const r of rows) {
      await notifications.queue({ userId: r.user_id, mobile: r.mobile, key: 'EXPIRY_ALERT', values: { batch: r.batch_number, medicine: r.name, date: r.expiry_date, qty: r.quantity_available }, dedupeKey: `expiry:${r.id}:${r.user_id}:${week}` });
    }
    return { alerts: rows.length };
  },

  /** Daily: low-stock alerts. */
  async lowStockAlerts() {
    const rows = await db.many(
      `SELECT sl.pharmacy_id, m.name, sl.min_stock_level, COALESCE(SUM(b.quantity_available) FILTER (WHERE b.expiry_date > CURRENT_DATE AND b.written_off_at IS NULL),0)::int AS available
         FROM stock_levels sl JOIN medicines m ON m.id=sl.medicine_id LEFT JOIN stock_batches b ON b.medicine_id=sl.medicine_id AND b.pharmacy_id=sl.pharmacy_id
        GROUP BY sl.pharmacy_id, m.name, sl.min_stock_level
       HAVING COALESCE(SUM(b.quantity_available) FILTER (WHERE b.expiry_date > CURRENT_DATE AND b.written_off_at IS NULL),0) <= sl.min_stock_level`);
    const day = new Date().toISOString().slice(0, 10);
    for (const r of rows) {
      const staff = await db.many('SELECT ps.user_id, u.mobile FROM pharmacists ps JOIN users u ON u.id=ps.user_id WHERE ps.pharmacy_id=$1', [r.pharmacy_id]);
      for (const s of staff) await notifications.queue({ userId: s.user_id, mobile: s.mobile, key: 'LOW_STOCK', values: { medicine: r.name, qty: r.available, min: r.min_stock_level }, dedupeKey: `low:${r.pharmacy_id}:${r.name}:${s.user_id}:${day}` });
    }
    return { alerts: rows.length };
  },

  /** Daily: refill reminders to patients. */
  async refillReminders() {
    const due = await db.many(
      `SELECT r.id, r.remind_on, pi.medicine_name, p.mobile, p.user_id FROM refill_reminders r JOIN prescription_items pi ON pi.id=r.prescription_item_id
         JOIN patients p ON p.id=r.patient_id WHERE r.status='SCHEDULED' AND r.remind_on <= CURRENT_DATE + $1::int`, [config.jobs.refillLeadDays]);
    for (const r of due) {
      await notifications.queue({ userId: r.user_id, mobile: r.mobile, key: 'REFILL_REMINDER', values: { medicine: r.medicine_name, date: r.remind_on }, dedupeKey: `refill:${r.id}` });
      await db.query(`UPDATE refill_reminders SET status='SENT' WHERE id=$1`, [r.id]);
    }
    return { reminders: due.length };
  },

  /** Daily: mark prescriptions past validity as EXPIRED (only if no open order). */
  async expirePrescriptions() {
    const r = await db.query(
      `UPDATE prescriptions SET status='EXPIRED' WHERE status='ACTIVE' AND valid_until < CURRENT_DATE
         AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.prescription_id=prescriptions.id AND o.status IN ('ACCEPTED','READY'))`);
    return { expired: r.rowCount };
  },

  /** Push consented dispense records to the Shared Health Record. */
  async shrSync() {
    const { buildDispenseBundle } = require('../routes/interop');
    const rows = await db.many(`SELECT * FROM interop_outbox WHERE target='SHR' AND status IN ('PENDING','FAILED') AND attempts < 5 ORDER BY created_at LIMIT 20`);
    let delivered = 0;
    for (const r of rows) {
      try {
        const bundle = await buildDispenseBundle(r.entity_id);
        await shr.pushDispenseRecord(bundle);
        await db.query(`UPDATE interop_outbox SET status='DELIVERED', delivered_at=now(), attempts=attempts+1, payload=$2 WHERE id=$1`, [r.id, JSON.stringify(bundle)]);
        delivered++;
      } catch (e) {
        await db.query(`UPDATE interop_outbox SET status=$2, attempts=attempts+1, last_error=$3 WHERE id=$1`, [r.id, e.code === 'PENDING_INTEGRATION' ? 'PENDING_INTEGRATION' : 'FAILED', e.message.slice(0, 300)]);
      }
    }
    return { processed: rows.length, delivered };
  },
};

const schedule = [
  ['dispatchNotifications', 30_000],
  ['shrSync', 5 * 60_000],
  ['expiryAlerts', 24 * 3600_000],
  ['lowStockAlerts', 24 * 3600_000],
  ['refillReminders', 6 * 3600_000],
  ['expirePrescriptions', 24 * 3600_000],
];

const timers = [];
let bull = null;

async function start() {
  if (!config.jobs.enabled) return;
  if (config.redisUrl) {
    const { Queue, Worker } = require('bullmq');
    const connection = { url: config.redisUrl };
    const queue = new Queue('pharmacy-jobs', { connection });
    for (const [name, every] of schedule) await queue.upsertJobScheduler(name, { every }, { name });
    const worker = new Worker('pharmacy-jobs', async (job) => jobs[job.name](), { connection, concurrency: 1 });
    worker.on('failed', (job, err) => console.error(`[jobs] ${job?.name} failed:`, err.message));
    bull = { queue, worker };
    console.log('[jobs] BullMQ scheduler started (Redis)');
    return;
  }
  for (const [name, every] of schedule) {
    const run = () => jobs[name]().catch((e) => console.error(`[jobs] ${name}:`, e.message));
    setTimeout(run, 5000);
    timers.push(setInterval(run, every));
  }
  console.log('[jobs] in-process scheduler started (no REDIS_URL)');
}

async function stop() {
  timers.forEach(clearInterval);
  if (bull) { await bull.worker.close(); await bull.queue.close(); }
}

module.exports = { jobs, start, stop };
