/**
 * SMS gateway adapter.
 *  - mock (default): logs messages and reports provider "mock". No SMS is actually sent.
 *  - http: generic POST to SMS_HTTP_URL with JSON {to, sender, message, dltTemplateId, dltEntityId}.
 *    Map this to your contracted DLT-registered provider; no provider endpoint is assumed here.
 */
const config = require('../../config');
const templates = require('./dlt-templates.json');

function render(key, values) {
  const t = templates[key];
  if (!t) throw new Error(`Unknown SMS template ${key}`);
  let i = 0;
  const text = t.text.replace(/\{#var#\}/g, () => String(values[t.vars[i++]] ?? '').slice(0, 30));
  return { text, dltTemplateId: t.dltTemplateId };
}

async function send({ mobile, key, values }) {
  const { text, dltTemplateId } = render(key, values);
  const c = config.integrations.sms;
  if (c.provider === 'mock') {
    if (!config.isTest) console.log(`[sms:mock] to=${mobile} tpl=${key} :: ${key === 'OTP_LOGIN' ? text.replace(/^\d{6}/, '******') : text}`);
    return { provider: 'mock', messageId: `mock-${Date.now()}`, text, dltTemplateId };
  }
  if (c.provider === 'http') {
    if (!c.httpUrl) throw new Error('SMS_HTTP_URL not configured');
    if (dltTemplateId.startsWith('PENDING')) throw new Error(`DLT template for ${key} is not registered yet`);
    const res = await fetch(c.httpUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(c.httpAuthHeader ? { Authorization: c.httpAuthHeader } : {}) },
      body: JSON.stringify({ to: `91${mobile}`, sender: c.senderId, message: text, dltTemplateId, dltEntityId: c.dltEntityId }),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new Error(`SMS gateway HTTP ${res.status}`);
    const body = await res.json().catch(() => ({}));
    return { provider: 'http', messageId: body.messageId || body.id || null, text, dltTemplateId };
  }
  throw new Error(`Unknown SMS_PROVIDER ${c.provider}`);
}

module.exports = { send, render, templates };
