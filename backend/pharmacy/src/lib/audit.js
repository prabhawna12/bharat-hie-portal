const db = require('../db');

/**
 * Append an audit record. The database trigger chains hashes and forbids UPDATE/DELETE.
 * Pass a transaction client as `client` to keep the audit entry atomic with the change.
 */
async function audit({ req, actor, action, entityType, entityId, districtId, details = {} }, client) {
  const user = actor || req?.user || null;
  const q = client || db;
  await q.query(
    `INSERT INTO audit_logs (actor_user_id, actor_role, action, entity_type, entity_id, district_id, ip, user_agent, details)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [
      user?.id || null,
      user?.role || 'system',
      action,
      entityType || null,
      entityId ? String(entityId) : null,
      districtId ?? user?.districtId ?? null,
      req?.ip || null,
      req?.get ? (req.get('user-agent') || '').slice(0, 300) : null,
      JSON.stringify(details),
    ],
  );
}

module.exports = { audit };
