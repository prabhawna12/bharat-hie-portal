const router = require('express').Router();
const db = require('../db');
const config = require('../config');
const { authenticate } = require('../middleware/auth');
const { cache, isRedisAvailable } = require('../lib/redis');
const { abdm, nhaTms } = require('../integrations');

/** Demo accounts are listed ONLY when DEMO_MODE=true (never in production). */
router.get('/demo-accounts', async (_req, res) => {
  if (!config.demoMode) return res.json({ demoMode: false, accounts: [] });
  const rows = await db.many(`SELECT u.full_name, u.mobile, u.role, d.name AS district FROM users u LEFT JOIN districts d ON d.id=u.district_id ORDER BY u.role, u.full_name`);
  res.json({ demoMode: true, staffPassword: 'Demo@12345', otpNote: 'OTP is shown on screen in demo mode', accounts: rows });
});

router.use(authenticate);

router.get('/districts', async (_req, res) => res.json(await cache.wrap('meta:districts', 300, () => db.many('SELECT id, code, name, state FROM districts ORDER BY name'))));

router.get('/pharmacies', async (req, res) => {
  const { district, q } = req.query;
  const rows = await db.many(
    `SELECT ph.id, ph.name, ph.address, ph.pincode, ph.phone, ph.ownership, ph.accepts_pmjay, ph.hfr_id, ph.hfr_verified, d.name AS district, ph.district_id
       FROM pharmacies ph JOIN districts d ON d.id=ph.district_id
      WHERE ph.is_active AND ($1::int IS NULL OR ph.district_id=$1) AND ($2::text IS NULL OR ph.name ILIKE '%'||$2||'%' OR ph.pincode=$2)
      ORDER BY ph.name LIMIT 100`, [district ? Number(district) : null, q || null]);
  res.json(rows);
});

router.get('/medicines', async (req, res) => {
  const q = (req.query.q || '').toString().slice(0, 60);
  const rows = await db.many(
    `SELECT m.id, m.name, m.generic_name, m.strength, m.dosage_form, m.schedule, m.mrp, m.ceiling_price, m.gst_rate, m.hsn_code, m.is_jan_aushadhi, c.name AS category
       FROM medicines m LEFT JOIN medicine_categories c ON c.id=m.category_id
      WHERE m.is_active AND ($1 = '' OR m.name ILIKE '%'||$1||'%' OR m.generic_name ILIKE '%'||$1||'%')
      ORDER BY m.name LIMIT 100`, [q]);
  res.json(rows);
});

router.get('/categories', async (_req, res) => res.json(await db.many('SELECT * FROM medicine_categories ORDER BY name')));

router.get('/integrations', (_req, res) => res.json({
  abdm: { ...abdm.status(), note: 'ABHA/HPR/HFR/Consent use mock adapters until ABDM sandbox credentials are configured' },
  nhaTms: { ...nhaTms.status(), note: 'PM-JAY claims are prepared locally; live NHA TMS submission is pending integration' },
  sms: { provider: config.integrations.sms.provider, note: 'DLT template IDs pending registration' },
  whatsapp: { enabled: config.integrations.whatsapp.enabled, note: 'Integration-ready, disabled' },
  redis: { configured: !!config.redisUrl, connected: isRedisAvailable() },
}));

module.exports = router;
