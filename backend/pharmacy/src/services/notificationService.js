const db = require('../db');
const sms = require('../integrations/sms');
const config = require('../config');

/** OTPs are sent synchronously and never persisted in the notifications table. */
async function sendOtpSms({ mobile, code, ttlMinutes }) {
  return sms.send({ mobile, key: 'OTP_LOGIN', values: { code, ttl: ttlMinutes } });
}

/**
 * Queue a notification (SMS + in-app). The dispatcher job sends queued SMS.
 * dedupeKey prevents duplicate alerts (e.g. same expiry alert twice in a day).
 */
async function queue({ userId = null, mobile = null, key, values = {}, dedupeKey = null, channel = 'SMS', inApp = true }, client) {
  const q = client || db;
  const { text, dltTemplateId } = sms.render(key, values);
  const rows = [];
  if (channel === 'SMS' && mobile) rows.push('SMS');
  if (inApp && userId) rows.push('IN_APP');
  for (const ch of rows) {
    await q.query(
      `INSERT INTO notifications (user_id, mobile, channel, template_key, dlt_template_id, payload, body, status, dedupe_key, sent_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT (dedupe_key) DO NOTHING`,
      [userId, ch === 'SMS' ? mobile : null, ch, key, ch === 'SMS' ? dltTemplateId : null, JSON.stringify(values), text,
        ch === 'IN_APP' ? 'SENT' : 'QUEUED', dedupeKey ? `${dedupeKey}:${ch}` : null, ch === 'IN_APP' ? new Date() : null]);
  }
}

/** Dispatcher: sends queued SMS with retry (max 5 attempts, then FAILED). */
async function dispatchQueued(limit = 50) {
  const pending = await db.many(
    `SELECT * FROM notifications WHERE status='QUEUED' AND channel IN ('SMS','WHATSAPP') AND scheduled_for <= now() ORDER BY scheduled_for LIMIT $1`, [limit]);
  let sent = 0;
  for (const n of pending) {
    try {
      const r = await sms.send({ mobile: n.mobile, key: n.template_key, values: n.payload });
      await db.query(`UPDATE notifications SET status='SENT', sent_at=now(), attempts=attempts+1, provider=$2, provider_message_id=$3 WHERE id=$1`, [n.id, r.provider, r.messageId]);
      sent++;
    } catch (e) {
      await db.query(
        `UPDATE notifications SET attempts=attempts+1, last_error=$2,
           status = CASE WHEN attempts+1 >= 5 THEN 'FAILED' ELSE 'QUEUED' END,
           scheduled_for = now() + (power(2, attempts+1) || ' minutes')::interval WHERE id=$1`, [n.id, e.message.slice(0, 300)]);
    }
  }
  return { processed: pending.length, sent, whatsappEnabled: config.integrations.whatsapp.enabled };
}

module.exports = { sendOtpSms, queue, dispatchQueued };
