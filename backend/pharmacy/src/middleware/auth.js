/**
 * Authentication & role-based access control.
 * - Access token: signed JWT (HS256) carrying the session id. Sent as an HttpOnly, SameSite=Strict
 *   cookie for the browser app, or as "Authorization: Bearer" for API clients.
 * - Every request re-checks that the session is not revoked/expired (server-side logout).
 * - State-changing browser requests must carry the X-Requested-With header (CSRF defence,
 *   in addition to SameSite=Strict cookies).
 */
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const config = require('../config');
const db = require('../db');
const { unauthorized, forbidden } = require('../lib/errors');

const COOKIE = 'bhie_session';
const sessionCache = new Map(); // sid -> { user, exp }

async function loadPrincipal(userId) {
  const u = await db.one(
    `SELECT u.id, u.full_name, u.mobile, u.role, u.district_id, u.status, u.preferred_language,
            p.id AS patient_id, d.id AS doctor_id, d.hpr_verified,
            ph.id AS pharmacist_id, ph.pharmacy_id, ph.registration_verified, ph.registration_valid_until, ph.can_dispense_restricted,
            o.id AS officer_id, COALESCE(o.district_id, phy.district_id, u.district_id) AS effective_district_id
       FROM users u
       LEFT JOIN patients p ON p.user_id = u.id
       LEFT JOIN doctors d ON d.user_id = u.id
       LEFT JOIN pharmacists ph ON ph.user_id = u.id
       LEFT JOIN pharmacies phy ON phy.id = ph.pharmacy_id
       LEFT JOIN district_officers o ON o.user_id = u.id
      WHERE u.id = $1`, [userId]);
  if (!u) return null;
  return {
    id: u.id, name: u.full_name, mobile: u.mobile, role: u.role, status: u.status, language: u.preferred_language,
    districtId: u.effective_district_id,
    patientId: u.patient_id, doctorId: u.doctor_id, doctorVerified: u.hpr_verified,
    pharmacistId: u.pharmacist_id, pharmacyId: u.pharmacy_id,
    pharmacistVerified: u.registration_verified, registrationValidUntil: u.registration_valid_until,
    canDispenseRestricted: u.can_dispense_restricted, officerId: u.officer_id,
  };
}

function signToken(sessionId, user) {
  return jwt.sign({ sid: sessionId, role: user.role }, config.jwt.secret, {
    subject: user.id, issuer: config.jwt.issuer, expiresIn: `${config.jwt.accessTtlMinutes}m`, algorithm: 'HS256',
  });
}

function setSessionCookie(res, token) {
  res.cookie(COOKIE, token, {
    httpOnly: true, sameSite: 'strict', secure: config.isProd, path: '/',
    maxAge: config.jwt.accessTtlMinutes * 60 * 1000,
  });
}

function readToken(req) {
  const h = req.get('authorization');
  if (h && h.startsWith('Bearer ')) return { token: h.slice(7), viaCookie: false };
  if (req.cookies?.[COOKIE]) return { token: req.cookies[COOKIE], viaCookie: true };
  return null;
}

async function authenticate(req, _res, next) {
  try {
    const t = readToken(req);
    if (!t) return next(unauthorized());
    let payload;
    try {
      payload = jwt.verify(t.token, config.jwt.secret, { issuer: config.jwt.issuer, algorithms: ['HS256'] });
    } catch {
      return next(unauthorized('Session expired or invalid. Please log in again.'));
    }
    if (t.viaCookie && !['GET', 'HEAD', 'OPTIONS'].includes(req.method) && !req.get('x-requested-with')) {
      return next(forbidden('Missing X-Requested-With header'));
    }
    const cached = sessionCache.get(payload.sid);
    let user;
    if (cached && cached.exp > Date.now()) {
      user = cached.user;
    } else {
      const sess = await db.one('SELECT user_id, expires_at, revoked_at FROM sessions WHERE id=$1', [payload.sid]);
      if (!sess || sess.revoked_at || new Date(sess.expires_at) < new Date() || sess.user_id !== payload.sub) {
        return next(unauthorized('Session has ended. Please log in again.'));
      }
      user = await loadPrincipal(payload.sub);
      if (!user || user.status !== 'ACTIVE') return next(unauthorized('Account is not active'));
      sessionCache.set(payload.sid, { user, exp: Date.now() + 30_000 });
    }
    req.user = user;
    req.sessionId = payload.sid;
    next();
  } catch (e) { next(e); }
}

function invalidateSessionCache(sid) { if (sid) sessionCache.delete(sid); else sessionCache.clear(); }

/** Allow only the listed roles. */
const requireRole = (...roles) => (req, _res, next) => {
  if (!req.user) return next(unauthorized());
  if (!roles.includes(req.user.role)) return next(forbidden(`This action is limited to: ${roles.join(', ')}`));
  next();
};

/** Interoperability endpoints (other Bharat HIE modules) authenticate with an API key. */
function requireInteropKey(req, _res, next) {
  const key = req.get('x-api-key') || '';
  const ok = config.interopApiKeys.some((k) => k.length === key.length && crypto.timingSafeEqual(Buffer.from(k), Buffer.from(key)));
  if (!ok) return next(unauthorized('Valid X-Api-Key required'));
  req.user = { id: null, role: 'system', name: 'interop-client' };
  next();
}

module.exports = { authenticate, requireRole, requireInteropKey, signToken, setSessionCookie, loadPrincipal, invalidateSessionCache, COOKIE };
