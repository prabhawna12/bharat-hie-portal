const db = require('../db');

/** True if the patient has an active GRANTED consent for this grantee + purpose. */
async function hasConsent({ patientId, granteeType, granteeId = null, purpose }, client) {
  const q = client || db;
  const r = await q.query(
    `SELECT 1 FROM patient_consents
      WHERE patient_id=$1 AND grantee_type=$2 AND (grantee_id IS NOT DISTINCT FROM $3) AND purpose=$4
        AND status='GRANTED' AND (expires_at IS NULL OR expires_at > now()) LIMIT 1`,
    [patientId, granteeType, granteeId, purpose]);
  return r.rowCount > 0;
}

/** Grant (or re-grant) consent; idempotent for an existing active grant. */
async function grant({ patientId, granteeType, granteeId = null, purpose, hiTypes = ['Prescription'], source = 'LOCAL', days = 365, requestedBy = null }, client) {
  const q = client || db;
  if (await hasConsent({ patientId, granteeType, granteeId, purpose }, q)) return null;
  const r = await q.query(
    `INSERT INTO patient_consents (patient_id, grantee_type, grantee_id, purpose, hi_types, status, source, granted_at, expires_at, requested_by)
     VALUES ($1,$2,$3,$4,$5,'GRANTED',$6, now(), now() + ($7 || ' days')::interval, $8) RETURNING id`,
    [patientId, granteeType, granteeId, purpose, hiTypes, source, String(days), requestedBy]);
  return r.rows[0].id;
}

module.exports = { hasConsent, grant };
