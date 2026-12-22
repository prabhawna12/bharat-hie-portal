/**
 * Central, validated configuration. All environment variables are read here only.
 */
require('dotenv').config({ quiet: true });
const crypto = require('crypto');

const env = process.env.NODE_ENV || 'development';
const isProd = env === 'production';
const isTest = env === 'test';

function bool(v, def = false) {
  if (v === undefined || v === '') return def;
  return ['1', 'true', 'yes', 'on'].includes(String(v).toLowerCase());
}
function int(v, def) {
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) ? n : def;
}
function key32(name, devFallbackSeed) {
  const raw = process.env[name];
  if (raw) {
    const buf = Buffer.from(raw, 'base64');
    if (buf.length !== 32) throw new Error(`${name} must be 32 bytes, base64 encoded (run "npm run keys:generate")`);
    return buf;
  }
  if (isProd) throw new Error(`${name} is required in production`);
  // Deterministic development-only key so local data stays readable across restarts.
  return crypto.createHash('sha256').update(`dev-only:${devFallbackSeed}`).digest();
}
function secret(name, devValue) {
  const v = process.env[name];
  if (v) {
    if (isProd && v.length < 32) throw new Error(`${name} must be at least 32 characters in production`);
    return v;
  }
  if (isProd) throw new Error(`${name} is required in production`);
  return devValue;
}

const demoMode = bool(process.env.DEMO_MODE, !isProd);
if (isProd && demoMode) throw new Error('DEMO_MODE must be false in production');

const config = {
  env, isProd, isTest,
  port: int(process.env.PORT, 4000),
  appBaseUrl: process.env.APP_BASE_URL || 'http://localhost:4000',
  trustProxy: process.env.TRUST_PROXY || (isProd ? '1' : 'loopback'),
  demoMode,
  databaseUrl: process.env.DATABASE_URL || 'postgres://postgres:postgres@localhost:5432/pharmacy_db',
  databaseSsl: bool(process.env.DATABASE_SSL, false),
  dbPoolMax: int(process.env.DB_POOL_MAX, 10),
  redisUrl: process.env.REDIS_URL || '',
  jwt: {
    secret: secret('JWT_SECRET', 'dev-only-jwt-secret-change-me-0123456789abcdef'),
    accessTtlMinutes: int(process.env.SESSION_TTL_MINUTES, 480),
    issuer: 'bharat-hie-pharmacy',
  },
  otp: {
    secret: secret('OTP_HMAC_SECRET', 'dev-only-otp-secret-0123456789abcdef'),
    ttlSeconds: int(process.env.OTP_TTL_SECONDS, 300),
    maxAttempts: int(process.env.OTP_MAX_ATTEMPTS, 5),
    maxPerMobilePerWindow: int(process.env.OTP_MAX_PER_MOBILE, 3),
    maxPerIpPerWindow: int(process.env.OTP_MAX_PER_IP, 20),
    windowMinutes: int(process.env.OTP_WINDOW_MINUTES, 15),
    // Development aid: returns the OTP in the API response. Refused in production.
    devEcho: !isProd && bool(process.env.OTP_DEV_ECHO, demoMode),
  },
  password: { bcryptRounds: int(process.env.BCRYPT_ROUNDS, isTest ? 4 : 12), maxFailed: 5, lockMinutes: 15 },
  encryption: {
    fileKey: key32('FILE_ENCRYPTION_KEY', 'file'),
    fieldKey: key32('FIELD_ENCRYPTION_KEY', 'field'),
    hmacKey: key32('LOOKUP_HMAC_KEY', 'lookup'),
    keyVersion: int(process.env.ENCRYPTION_KEY_VERSION, 1),
  },
  storageDir: process.env.STORAGE_DIR || require('path').join(__dirname, '..', '..', 'storage'),
  maxUploadBytes: int(process.env.MAX_UPLOAD_BYTES, 5 * 1024 * 1024),
  interopApiKeys: (process.env.INTEROP_API_KEYS || (isProd ? '' : 'dev-interop-key')).split(',').map((s) => s.trim()).filter(Boolean),
  jobs: {
    enabled: bool(process.env.JOBS_ENABLED, !isTest),
    expiryAlertDays: int(process.env.EXPIRY_ALERT_DAYS, 60),
    refillLeadDays: int(process.env.REFILL_LEAD_DAYS, 3),
  },
  rxValidityDays: int(process.env.RX_VALIDITY_DAYS, 30),
  gst: { defaultStateCode: process.env.GST_STATE_CODE || '27' },
  integrations: {
    abdm: {
      mode: process.env.ABDM_MODE || 'mock',          // mock | sandbox | production
      baseUrl: process.env.ABDM_BASE_URL || '',
      clientId: process.env.ABDM_CLIENT_ID || '',
      clientSecret: process.env.ABDM_CLIENT_SECRET || '',
    },
    nhaTms: {
      mode: process.env.NHA_TMS_MODE || 'mock',
      baseUrl: process.env.NHA_TMS_BASE_URL || '',
      apiKey: process.env.NHA_TMS_API_KEY || '',
    },
    sms: {
      provider: process.env.SMS_PROVIDER || 'mock',   // mock | http
      httpUrl: process.env.SMS_HTTP_URL || '',
      httpAuthHeader: process.env.SMS_HTTP_AUTH_HEADER || '',
      senderId: process.env.SMS_SENDER_ID || '',
      dltEntityId: process.env.SMS_DLT_ENTITY_ID || '',
    },
    whatsapp: {
      enabled: bool(process.env.WHATSAPP_ENABLED, false),
      apiUrl: process.env.WHATSAPP_API_URL || '',
      token: process.env.WHATSAPP_TOKEN || '',
    },
    shr: { mode: process.env.SHR_MODE || 'mock', baseUrl: process.env.SHR_BASE_URL || '' },
  },
};

module.exports = config;
