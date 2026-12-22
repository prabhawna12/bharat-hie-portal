const router = require('express').Router();
const { rateLimit } = require('express-rate-limit');
const { validate, z, s } = require('../lib/validate');
const auth = require('../services/authService');
const { authenticate, setSessionCookie, COOKIE, invalidateSessionCache } = require('../middleware/auth');
const config = require('../config');

const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: config.isTest ? 10000 : 60, standardHeaders: 'draft-7', legacyHeaders: false, message: { error: { code: 'RATE_LIMITED', message: 'Too many login attempts. Try again later.' } } });
router.use(limiter);

function respondSession(res, session) {
  setSessionCookie(res, session.token);
  res.json({ user: session.user, token: session.token });
}

router.post('/citizen/request-otp', validate(z.object({ mobile: s.mobile })), async (req, res) => {
  res.json(await auth.citizenRequestOtp(req.body, req));
});
router.post('/citizen/verify-otp', validate(z.object({ mobile: s.mobile, otp: s.otp, fullName: s.text(120).optional() })), async (req, res) => {
  respondSession(res, await auth.citizenVerifyOtp(req.body, req));
});
router.post('/staff/login', validate(z.object({ mobile: s.mobile, password: z.string().min(1).max(200) })), async (req, res) => {
  res.json(await auth.staffLogin(req.body, req));
});
router.post('/staff/verify-otp', validate(z.object({ ticket: z.string().min(10), otp: s.otp })), async (req, res) => {
  respondSession(res, await auth.staffVerify(req.body, req));
});
router.get('/me', authenticate, (req, res) => res.json({ user: req.user }));
router.post('/logout', authenticate, async (req, res) => {
  await auth.logout(req);
  invalidateSessionCache(req.sessionId);
  res.clearCookie(COOKIE, { path: '/' });
  res.json({ ok: true });
});
const strongPassword = z.string().min(10, 'must be at least 10 characters').max(200)
  .regex(/[A-Z]/, 'needs an uppercase letter').regex(/[a-z]/, 'needs a lowercase letter').regex(/\d/, 'needs a digit').regex(/[^A-Za-z0-9]/, 'needs a symbol');
router.post('/change-password', authenticate, validate(z.object({ currentPassword: z.string().min(1), newPassword: strongPassword })), async (req, res) => {
  await auth.changePassword(req, req.body);
  res.json({ ok: true });
});

module.exports = router;
