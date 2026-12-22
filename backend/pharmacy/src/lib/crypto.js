/**
 * Encryption helpers.
 *  - AES-256-GCM for files and sensitive fields (authenticated encryption).
 *  - HMAC-SHA256 for searchable lookups (e.g. ABHA number) and OTP hashing.
 */
const crypto = require('crypto');
const config = require('../config');

function encryptBuffer(buf, key = config.encryption.fileKey) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([cipher.update(buf), cipher.final()]);
  return { data, iv: iv.toString('base64'), authTag: cipher.getAuthTag().toString('base64') };
}
function decryptBuffer(data, ivB64, tagB64, key = config.encryption.fileKey) {
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivB64, 'base64'));
  decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
  return Buffer.concat([decipher.update(data), decipher.final()]);
}
/** Field encryption: returns "v1:iv:tag:ciphertext" (base64 parts). */
function encryptField(plain) {
  if (plain === null || plain === undefined || plain === '') return null;
  const { data, iv, authTag } = encryptBuffer(Buffer.from(String(plain), 'utf8'), config.encryption.fieldKey);
  return `v${config.encryption.keyVersion}:${iv}:${authTag}:${data.toString('base64')}`;
}
function decryptField(enc) {
  if (!enc) return null;
  const [, iv, tag, data] = enc.split(':');
  return decryptBuffer(Buffer.from(data, 'base64'), iv, tag, config.encryption.fieldKey).toString('utf8');
}
function lookupHash(value) {
  return crypto.createHmac('sha256', config.encryption.hmacKey).update(String(value).replace(/[^0-9a-zA-Z@.]/g, '').toLowerCase()).digest('hex');
}
function otpHash(mobile, code) {
  return crypto.createHmac('sha256', config.otp.secret).update(`${mobile}:${code}`).digest('hex');
}
function safeEqualHex(a, b) {
  const ba = Buffer.from(a, 'hex'); const bb = Buffer.from(b, 'hex');
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}
function sha256(buf) { return crypto.createHash('sha256').update(buf).digest('hex'); }
function randomOtp() { return String(crypto.randomInt(0, 1000000)).padStart(6, '0'); }

module.exports = { encryptBuffer, decryptBuffer, encryptField, decryptField, lookupHash, otpHash, safeEqualHex, sha256, randomOtp };
