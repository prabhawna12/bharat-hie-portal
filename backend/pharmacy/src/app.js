const path = require('path');
const crypto = require('crypto');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');
const { rateLimit } = require('express-rate-limit');
const config = require('./config');
const db = require('./db');
const { authenticate } = require('./middleware/auth');
const { AppError } = require('./lib/errors');
const { jobs } = require('./jobs');

const app = express();
app.set('trust proxy', config.trustProxy);
app.disable('x-powered-by');

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"], scriptSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", 'data:', 'blob:'], connectSrc: ["'self'"], frameSrc: ["'self'", 'blob:'], objectSrc: ["'self'", 'blob:'],
      frameAncestors: ["'none'"], upgradeInsecureRequests: config.isProd ? [] : null,
    },
  },
  hsts: config.isProd ? { maxAge: 31536000, includeSubDomains: true } : false,
  crossOriginEmbedderPolicy: false,
}));
// Same-origin app; CORS is closed by default. Add trusted origins via CORS_ORIGINS if another module's UI needs it.
const origins = (process.env.CORS_ORIGINS || '').split(',').filter(Boolean);
app.use(cors({ origin: origins.length ? origins : false, credentials: true }));
app.use(express.json({ limit: '8mb' }));
app.use(cookieParser());
if (!config.isTest) app.use(morgan(config.isProd ? 'combined' : 'dev'));

app.get('/health', async (_req, res) => {
  let dbOk = false;
  try { await db.query('SELECT 1'); dbOk = true; } catch { /* reported below */ }
  res.status(dbOk ? 200 : 503).json({ status: dbOk ? 'ok' : 'degraded', db: dbOk, service: 'bharat-hie-pharmacy', demoMode: config.demoMode, time: new Date().toISOString() });
});

app.use('/api', rateLimit({ windowMs: 60_000, limit: config.isTest ? 100000 : 600, standardHeaders: 'draft-7', legacyHeaders: false }));
app.use('/api/auth', require('./routes/auth'));
app.use('/api/interop', require('./routes/interop'));
app.use('/api/meta', require('./routes/meta'));

// --- Everything below requires a logged-in user -------------------------------
app.use('/api', authenticate);

/**
 * Idempotency for offline sync: POST requests carrying an Idempotency-Key header are executed once
 * per user; replays return the stored response. A different body with the same key is a conflict.
 */
app.use('/api', async (req, res, next) => {
  const key = req.get('idempotency-key');
  if (req.method !== 'POST' || !key) return next();
  if (!/^[\w-]{8,80}$/.test(key)) return next(new AppError(400, 'VALIDATION_ERROR', 'Invalid Idempotency-Key'));
  const hash = crypto.createHash('sha256').update(JSON.stringify(req.body || {})).digest('hex');
  try {
    const ins = await db.query(
      `INSERT INTO idempotency_keys (key, user_id, method, path, request_hash) VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING RETURNING key`,
      [key, req.user.id, req.method, req.originalUrl, hash]);
    if (!ins.rowCount) {
      const prev = await db.one('SELECT * FROM idempotency_keys WHERE user_id=$1 AND key=$2', [req.user.id, key]);
      if (prev.request_hash !== hash || prev.path !== req.originalUrl) return next(new AppError(409, 'IDEMPOTENCY_MISMATCH', 'This Idempotency-Key was already used for a different request'));
      if (prev.response_status === null) return next(new AppError(409, 'IN_PROGRESS', 'This request is still being processed'));
      res.set('Idempotent-Replay', 'true');
      return res.status(prev.response_status).json(prev.response_body);
    }
    const json = res.json.bind(res);
    res.json = (body) => {
      const status = res.statusCode;
      const store = status < 500
        ? db.query('UPDATE idempotency_keys SET response_status=$3, response_body=$4 WHERE user_id=$1 AND key=$2', [req.user.id, key, status, JSON.stringify(body)])
        : db.query('DELETE FROM idempotency_keys WHERE user_id=$1 AND key=$2', [req.user.id, key]); // allow retry after server error
      store.catch(() => {}).finally(() => json(body));
      return res;
    };
    next();
  } catch (e) { next(e); }
});

app.use('/api', require('./routes/clinical'));
app.use('/api', require('./routes/pharmacy'));
app.use('/api', require('./routes/reports'));
app.use('/api', require('./routes/care'));
app.use('/api', require('./routes/rxnet'));

// Development-only: trigger scheduled jobs manually for testing.
app.post('/api/dev/jobs/:name', (req, res, next) => {
  if (!config.demoMode) return next(new AppError(404, 'NOT_FOUND', 'Not found'));
  const fn = jobs[req.params.name];
  if (!fn) return next(new AppError(404, 'NOT_FOUND', `Unknown job. Available: ${Object.keys(jobs).join(', ')}`));
  fn().then((r) => res.json({ job: req.params.name, result: r })).catch(next);
});

app.use('/api', (_req, _res, next) => next(new AppError(404, 'NOT_FOUND', 'API route not found')));

// ---- Static PWA ---------------------------------------------------------------
app.use(express.static(path.join(__dirname, '..', 'public'), {
  setHeaders: (res, file) => { if (file.endsWith('sw.js') || file.endsWith('.html')) res.set('Cache-Control', 'no-cache'); },
}));
app.get(/^\/(?!api\/).*/, (_req, res) => res.sendFile(path.join(__dirname, '..', 'public', 'index.html')));

// ---- Errors -------------------------------------------------------------------
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, _next) => {
  if (err.type === 'entity.parse.failed') err = new AppError(400, 'VALIDATION_ERROR', 'Request body is not valid JSON');
  if (err.type === 'entity.too.large') err = new AppError(413, 'TOO_LARGE', 'Request is too large');
  if (err.code === '23505') err = new AppError(409, 'CONFLICT', 'A record with these details already exists');
  if (err.code === '23503') err = new AppError(400, 'VALIDATION_ERROR', 'Referenced record does not exist');
  if (err.code === '23514') err = new AppError(400, 'VALIDATION_ERROR', `Value rejected by data rule (${err.constraint || 'check'})`);
  if (err.code === '22P02') err = new AppError(400, 'VALIDATION_ERROR', 'Invalid identifier format');
  if (err.code === 'PENDING_INTEGRATION') err = new AppError(503, 'PENDING_INTEGRATION', err.message);
  if (err instanceof AppError) {
    return res.status(err.status).json({ error: { code: err.code, message: err.message, details: err.details } });
  }
  console.error('[error]', req.method, req.originalUrl, err);
  res.status(500).json({ error: { code: 'INTERNAL', message: 'Something went wrong. Please try again.' } });
});

module.exports = app;
