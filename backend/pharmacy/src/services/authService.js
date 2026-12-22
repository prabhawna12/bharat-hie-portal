const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const config = require('../config');
const db = require('../db');
const { otpHash, safeEqualHex, randomOtp } = require('../lib/crypto');
const { unauthorized, tooMany, badRequest, forbidden } = require('../lib/errors');
const { audit } = require('../lib/audit');
const notifications = require('./notificationService');
const { signToken, loadPrincipal } = require('../middleware/auth');

const STAFF_ROLES = ['doctor', 'pharmacist', 'officer'];

async function enforceOtpRateLimit(mobile, ip) {
  const w = config.otp.windowMinutes;
  const r = await db.one(
    `SELECT
       (SELECT count(*) FROM otp_codes WHERE mobile=$1 AND created_at > now() - ($3 || ' minutes')::interval) AS by_mobile,
       (SELECT count(*) FROM otp_codes WHERE ip=$2 AND created_at > now() - ($3 || ' minutes')::interval) AS by_ip`,
    [mobile, ip, String(w)]);
  if (r.by_mobile >= config.otp.maxPerMobilePerWindow) throw tooMany(`Too many OTP requests for this number. Try again after ${w} minutes.`);
  if (r.by_ip >= config.otp.maxPerIpPerWindow) throw tooMany('Too many OTP requests from this network. Try again later.');
}

async function issueOtp({ mobile, purpose, ip, userId, language }) {
  await enforceOtpRateLimit(mobile, ip);
  const code = randomOtp();
  // Invalidate earlier unused codes for the same purpose.
  await db.query(`UPDATE otp_codes SET consumed_at = now() WHERE mobile=$1 AND purpose=$2 AND consumed_at IS NULL`, [mobile, purpose]);
  await db.query(
    `INSERT INTO otp_codes (mobile, purpose, code_hash, expires_at, max_attempts, ip)
     VALUES ($1,$2,$3, now() + ($4 || ' seconds')::interval, $5, $6)`,
    [mobile, purpose, otpHash(mobile, code), String(config.otp.ttlSeconds), config.otp.maxAttempts, ip]);
  // OTPs are sent immediately (not via the scheduled queue) and are never stored in plain text.
  await notifications.sendOtpSms({ mobile, code, userId, language, ttlMinutes: Math.round(config.otp.ttlSeconds / 60) });
  return config.otp.devEcho ? code : undefined;
}

async function verifyOtp({ mobile, purpose, code }) {
  const row = await db.one(
    `SELECT * FROM otp_codes WHERE mobile=$1 AND purpose=$2 AND consumed_at IS NULL ORDER BY created_at DESC LIMIT 1`, [mobile, purpose]);
  if (!row) throw unauthorized('No active OTP. Please request a new one.');
  if (new Date(row.expires_at) < new Date()) throw unauthorized('OTP has expired. Please request a new one.');
  if (row.attempts >= row.max_attempts) throw tooMany('Too many incorrect attempts. Please request a new OTP.');
  if (!safeEqualHex(row.code_hash, otpHash(mobile, code))) {
    await db.query('UPDATE otp_codes SET attempts = attempts + 1 WHERE id=$1', [row.id]);
    const left = row.max_attempts - row.attempts - 1;
    throw unauthorized(`Incorrect OTP. ${left} attempt(s) left.`);
  }
  await db.query('UPDATE otp_codes SET consumed_at = now() WHERE id=$1', [row.id]);
}

async function createSession(user, req) {
  const s = await db.one(
    `INSERT INTO sessions (user_id, ip, user_agent, expires_at) VALUES ($1,$2,$3, now() + ($4 || ' minutes')::interval) RETURNING id`,
    [user.id, req.ip, (req.get('user-agent') || '').slice(0, 300), String(config.jwt.accessTtlMinutes)]);
  await db.query('UPDATE users SET last_login_at = now(), failed_login_attempts = 0, locked_until = NULL WHERE id=$1', [user.id]);
  const principal = await loadPrincipal(user.id);
  return { token: signToken(s.id, principal), user: principal, sessionId: s.id };
}

// ---------------- Citizen: mobile OTP --------------------------------------
async function citizenRequestOtp({ mobile }, req) {
  const user = await db.one('SELECT id, role, status, preferred_language FROM users WHERE mobile=$1', [mobile]);
  if (user && user.role !== 'citizen') throw badRequest('This number belongs to a staff account. Use staff login.');
  if (user && user.status !== 'ACTIVE') throw forbidden('Account is not active');
  const devOtp = await issueOtp({ mobile, purpose: 'CITIZEN_LOGIN', ip: req.ip, userId: user?.id, language: user?.preferred_language });
  return { sent: true, expiresInSeconds: config.otp.ttlSeconds, newUser: !user, devOtp };
}

async function citizenVerifyOtp({ mobile, otp, fullName }, req) {
  await verifyOtp({ mobile, purpose: 'CITIZEN_LOGIN', code: otp });
  let user = await db.one('SELECT * FROM users WHERE mobile=$1', [mobile]);
  if (!user) {
    // First login: self-register a citizen account. A patient record is linked (or created).
    if (!fullName || fullName.trim().length < 2) throw badRequest('Full name is required to create your account');
    user = await db.tx(async (c) => {
      const u = (await c.query(`INSERT INTO users (mobile, full_name, role) VALUES ($1,$2,'citizen') RETURNING *`, [mobile, fullName.trim()])).rows[0];
      const existing = (await c.query('SELECT id FROM patients WHERE mobile=$1 AND user_id IS NULL ORDER BY created_at LIMIT 1', [mobile])).rows[0];
      if (existing) await c.query('UPDATE patients SET user_id=$1 WHERE id=$2', [u.id, existing.id]);
      else await c.query('INSERT INTO patients (user_id, full_name, mobile) VALUES ($1,$2,$3)', [u.id, u.full_name, mobile]);
      await audit({ req, actor: { id: u.id, role: 'citizen' }, action: 'CITIZEN_REGISTERED', entityType: 'user', entityId: u.id }, c);
      return u;
    });
  }
  if (user.role !== 'citizen') throw badRequest('Use staff login for this account');
  if (user.status !== 'ACTIVE') throw forbidden('Account is not active');
  const session = await createSession(user, req);
  await audit({ req, actor: session.user, action: 'LOGIN_SUCCESS', entityType: 'user', entityId: user.id, details: { method: 'OTP' } });
  return session;
}

// ---------------- Staff: password + OTP (two factors) ------------------------
async function staffLogin({ mobile, password }, req) {
  const user = await db.one('SELECT * FROM users WHERE mobile=$1', [mobile]);
  const generic = unauthorized('Invalid mobile number or password');
  if (!user || !STAFF_ROLES.includes(user.role) || !user.password_hash) {
    await bcrypt.compare(password, '$2a$12$C6UzMDM.H6dfI/f/IKcEeO8Vb9gD8rZ0x6Xr0lD5Yt0p1pXl4mY0K'); // constant-ish time
    throw generic;
  }
  if (user.status === 'DISABLED') throw forbidden('Account disabled. Contact the administrator.');
  if (user.locked_until && new Date(user.locked_until) > new Date()) {
    throw tooMany(`Account temporarily locked after repeated failures. Try again after ${new Date(user.locked_until).toLocaleTimeString('en-IN')}.`);
  }
  const ok = await bcrypt.compare(password, user.password_hash);
  if (!ok) {
    const fails = user.failed_login_attempts + 1;
    const lock = fails >= config.password.maxFailed;
    await db.query(
      `UPDATE users SET failed_login_attempts=$2, locked_until = CASE WHEN $3 THEN now() + ($4 || ' minutes')::interval ELSE locked_until END WHERE id=$1`,
      [user.id, lock ? 0 : fails, lock, String(config.password.lockMinutes)]);
    await audit({ req, actor: { id: user.id, role: user.role }, action: lock ? 'ACCOUNT_LOCKED' : 'LOGIN_FAILED', entityType: 'user', entityId: user.id });
    throw generic;
  }
  const devOtp = await issueOtp({ mobile, purpose: 'STAFF_LOGIN', ip: req.ip, userId: user.id, language: user.preferred_language });
  const ticket = jwt.sign({ purpose: 'staff-otp', mobile }, config.jwt.secret, { subject: user.id, expiresIn: '10m', issuer: config.jwt.issuer });
  return { otpRequired: true, ticket, expiresInSeconds: config.otp.ttlSeconds, devOtp, maskedMobile: `XXXXXX${mobile.slice(-4)}` };
}

async function staffVerify({ ticket, otp }, req) {
  let p;
  try { p = jwt.verify(ticket, config.jwt.secret, { issuer: config.jwt.issuer }); } catch { throw unauthorized('Login step expired. Please sign in again.'); }
  if (p.purpose !== 'staff-otp') throw unauthorized('Invalid login ticket');
  await verifyOtp({ mobile: p.mobile, purpose: 'STAFF_LOGIN', code: otp });
  const user = await db.one('SELECT * FROM users WHERE id=$1', [p.sub]);
  if (!user || user.status !== 'ACTIVE') throw forbidden('Account is not active');
  const session = await createSession(user, req);
  await audit({ req, actor: session.user, action: 'LOGIN_SUCCESS', entityType: 'user', entityId: user.id, details: { method: 'PASSWORD+OTP' } });
  return session;
}

async function logout(req) {
  await db.query('UPDATE sessions SET revoked_at = now() WHERE id=$1', [req.sessionId]);
  await audit({ req, action: 'LOGOUT', entityType: 'user', entityId: req.user.id });
}

async function changePassword(req, { currentPassword, newPassword }) {
  const u = await db.one('SELECT password_hash FROM users WHERE id=$1', [req.user.id]);
  if (!u.password_hash || !(await bcrypt.compare(currentPassword, u.password_hash))) throw unauthorized('Current password is incorrect');
  const hash = await bcrypt.hash(newPassword, config.password.bcryptRounds);
  await db.query('UPDATE users SET password_hash=$2 WHERE id=$1', [req.user.id, hash]);
  // Revoke all other sessions.
  await db.query('UPDATE sessions SET revoked_at = now() WHERE user_id=$1 AND id<>$2 AND revoked_at IS NULL', [req.user.id, req.sessionId]);
  await audit({ req, action: 'PASSWORD_CHANGED', entityType: 'user', entityId: req.user.id });
}

module.exports = { citizenRequestOtp, citizenVerifyOtp, staffLogin, staffVerify, logout, changePassword, STAFF_ROLES };
