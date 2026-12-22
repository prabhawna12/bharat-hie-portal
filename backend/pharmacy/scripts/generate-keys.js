#!/usr/bin/env node
// Prints fresh secrets for .env. Store production secrets in a secrets manager, not in git.
const c = require('crypto');
const k = () => c.randomBytes(32).toString('base64');
console.log(`JWT_SECRET=${c.randomBytes(48).toString('base64url')}
OTP_HMAC_SECRET=${c.randomBytes(48).toString('base64url')}
FILE_ENCRYPTION_KEY=${k()}
FIELD_ENCRYPTION_KEY=${k()}
LOOKUP_HMAC_KEY=${k()}`);
