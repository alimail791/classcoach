// Minimal Stripe client for US tutoring subscriptions (no SDK — plain HTTPS
// calls to the Stripe API, like lib/mailer.js does for Resend).
//
// Turned on by setting STRIPE_SECRET_KEY (sk_live_… or sk_test_…) and,
// for the webhook, STRIPE_WEBHOOK_SECRET (whsec_…). Until then the pay page
// shows "payments coming soon" and asks parents to email instead.
const crypto = require('crypto');

function secretKey() {
  return (process.env.STRIPE_SECRET_KEY || '').trim();
}
function isConfigured() {
  return Boolean(secretKey());
}

// Stripe's API takes form-encoded bodies with bracketed keys for nested data.
function encode(obj, prefix, out = []) {
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (typeof v === 'object') encode(v, key, out);
    else out.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(v))}`);
  }
  return out.join('&');
}

async function api(method, path, params) {
  const res = await fetch(`https://api.stripe.com/v1${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${secretKey()}`,
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: params ? encode(params) : undefined
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((body.error && body.error.message) || `Stripe API error (HTTP ${res.status})`);
  return body;
}

// Verifies the Stripe-Signature header (v1 HMAC-SHA256 over "timestamp.payload").
function verifyWebhook(rawBody, header, toleranceSec = 300) {
  const secret = (process.env.STRIPE_WEBHOOK_SECRET || '').trim();
  if (!secret || !header) return null;
  const parts = Object.fromEntries(
    String(header)
      .split(',')
      .map((p) => p.split('='))
      .filter((p) => p.length === 2 && (p[0] === 't' || p[0] === 'v1'))
  );
  const sigs = String(header)
    .split(',')
    .filter((p) => p.startsWith('v1='))
    .map((p) => p.slice(3));
  const t = parseInt(parts.t, 10);
  if (!t || !sigs.length || Math.abs(Date.now() / 1000 - t) > toleranceSec) return null;
  const expected = crypto.createHmac('sha256', secret).update(`${t}.${rawBody}`).digest('hex');
  const ok = sigs.some((s) => s.length === expected.length && crypto.timingSafeEqual(Buffer.from(s), Buffer.from(expected)));
  if (!ok) return null;
  try {
    return JSON.parse(rawBody);
  } catch (e) {
    return null;
  }
}

module.exports = { isConfigured, api, verifyWebhook };
