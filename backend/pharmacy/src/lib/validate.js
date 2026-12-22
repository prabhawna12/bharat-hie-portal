const { z } = require('zod');
const { badRequest } = require('./errors');

/** Express middleware factory: validates req[source] against a zod schema and replaces it with parsed data. */
function validate(schema, source = 'body') {
  return (req, _res, next) => {
    const result = schema.safeParse(req[source] ?? {});
    if (!result.success) {
      const details = result.error.issues.map((i) => ({ field: i.path.join('.') || source, message: i.message }));
      return next(badRequest(`Invalid input: ${details.map((d) => `${d.field} - ${d.message}`).join('; ')}`, details));
    }
    if (source === 'query') req.validQuery = result.data; else req[source] = result.data;
    next();
  };
}

const s = {
  uuid: z.string().uuid('must be a valid UUID'),
  mobile: z.string().trim().regex(/^[6-9]\d{9}$/, 'must be a 10-digit Indian mobile number'),
  otp: z.string().trim().regex(/^\d{6}$/, 'must be a 6-digit code'),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'must be a date in YYYY-MM-DD format'),
  text: (max = 500) => z.string().trim().max(max),
  reqText: (min = 1, max = 500) => z.string().trim().min(min, `must be at least ${min} characters`).max(max),
  posInt: z.coerce.number().int().positive(),
  money: z.coerce.number().nonnegative().multipleOf(0.01),
  abha: z.string().trim().regex(/^\d{2}-?\d{4}-?\d{4}-?\d{4}$/, 'must be a 14-digit ABHA number (XX-XXXX-XXXX-XXXX)'),
  page: z.object({ limit: z.coerce.number().int().min(1).max(200).default(50), offset: z.coerce.number().int().min(0).default(0) }),
};

module.exports = { validate, z, s };
