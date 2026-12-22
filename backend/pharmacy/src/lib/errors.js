class AppError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}
const badRequest = (msg, details) => new AppError(400, 'VALIDATION_ERROR', msg, details);
const unauthorized = (msg = 'Authentication required') => new AppError(401, 'UNAUTHORIZED', msg);
const forbidden = (msg = 'You do not have permission for this action') => new AppError(403, 'FORBIDDEN', msg);
const notFound = (what = 'Record') => new AppError(404, 'NOT_FOUND', `${what} not found`);
const conflict = (msg, details) => new AppError(409, 'CONFLICT', msg, details);
const tooMany = (msg) => new AppError(429, 'RATE_LIMITED', msg);
const consentRequired = (msg = 'Patient consent is required for this action') => new AppError(403, 'CONSENT_REQUIRED', msg);

module.exports = { AppError, badRequest, unauthorized, forbidden, notFound, conflict, tooMany, consentRequired };
