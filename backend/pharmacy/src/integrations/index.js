/**
 * External integration adapters: ABDM (ABHA, HPR, HFR, Consent Manager, HIE), NHA TMS (PM-JAY),
 * Shared Health Record, price data (PMBJP / NPPA).
 *
 * IMPORTANT: Live adapters are intentionally NOT implemented with guessed endpoints. Official
 * API specifications, sandbox credentials and (for production) government approval are required:
 *   - ABDM sandbox: https://sandbox.abdm.gov.in (register, obtain client id/secret, follow current specs)
 *   - NHA TMS (PM-JAY): access through the National Health Authority / State Health Agency
 * Until configured, `mode` stays "mock" and every mock response carries `mock: true`.
 * Selecting a non-mock mode without an implemented live adapter returns PENDING_INTEGRATION.
 */
const crypto = require('crypto');
const config = require('../config');

class IntegrationPending extends Error {
  constructor(name) { super(`${name} live integration is pending (credentials/approval and official spec implementation required)`); this.code = 'PENDING_INTEGRATION'; }
}
const pending = (name) => { throw new IntegrationPending(name); };
const isMock = (mode) => !mode || mode === 'mock';

// Verhoeff-free simple checksum is NOT used: mock only validates format.
const abhaDigits = (abha) => String(abha).replace(/\D/g, '');

const abdm = {
  status: () => ({ mode: config.integrations.abdm.mode, live: !isMock(config.integrations.abdm.mode) && false }),
  async verifyAbha(abhaNumber, { name } = {}) {
    if (!isMock(config.integrations.abdm.mode)) pending('ABDM ABHA verification');
    const d = abhaDigits(abhaNumber);
    if (d.length !== 14) return { mock: true, verified: false, reason: 'ABHA number must have 14 digits' };
    return { mock: true, verified: true, abhaNumberMasked: `XX-XXXX-XXXX-${d.slice(-4)}`, name: name || null, note: 'Mock verification - format check only' };
  },
  async verifyHpr(hprId) {
    if (!isMock(config.integrations.abdm.mode)) pending('ABDM HPR verification');
    const ok = /^[0-9A-Za-z_.-]{6,40}$/.test(String(hprId || ''));
    return { mock: true, verified: ok, reason: ok ? null : 'Invalid HPR ID format' };
  },
  async verifyHfr(hfrId) {
    if (!isMock(config.integrations.abdm.mode)) pending('ABDM HFR verification');
    const ok = /^IN\d{10}$/.test(String(hfrId || ''));
    return { mock: true, verified: ok, reason: ok ? null : 'HFR ID should look like IN + 10 digits' };
  },
  async requestConsent({ patientId, purpose, hiTypes }) {
    if (!isMock(config.integrations.abdm.mode)) pending('ABDM Consent Manager');
    return { mock: true, consentRequestId: `MOCK-CR-${crypto.randomUUID()}`, status: 'REQUESTED', patientId, purpose, hiTypes };
  },
};

const nhaTms = {
  status: () => ({ mode: config.integrations.nhaTms.mode, live: false }),
  async submitClaim(claim) {
    if (!isMock(config.integrations.nhaTms.mode)) pending('NHA TMS claim submission');
    return { mock: true, claimReference: `MOCK-CLM-${Date.now()}`, status: 'SUBMITTED', note: 'Mock only - NOT submitted to NHA TMS', amount: claim.total_amount };
  },
  async claimStatus(ref) {
    if (!isMock(config.integrations.nhaTms.mode)) pending('NHA TMS claim status');
    return { mock: true, claimReference: ref, status: 'SUBMITTED', note: 'Mock status' };
  },
};

const shr = {
  async pushDispenseRecord(bundle) {
    if (!isMock(config.integrations.shr.mode)) pending('Shared Health Record');
    return { mock: true, accepted: true, id: `MOCK-SHR-${crypto.randomUUID()}`, resourceCount: bundle.entry?.length || 0 };
  },
};

module.exports = { abdm, nhaTms, shr, IntegrationPending };
