// One sender for every bulk / marketing email: the lead drip, weekly YNeet
// promo, product announcements, the blog roundup and broadcast.js.
//
// Why: Resend's free plan allows ~100 emails a day per account. When the
// bulk emails shared the OTP key, a busy day used it all up and new
// teachers never got their signup code (2 Dec 2026).
//
// - If BULK_RESEND_API_KEY is set (a second Resend account, ideally on a
//   subdomain such as news.classcoach.in, with BULK_FROM), bulk emails go
//   through it and OTP / password / receipt emails keep the main key to
//   themselves.
// - If it isn't set, bulk emails still use the main key but stop at
//   BULK_SHARED_DAILY_CAP a day (default 60), leaving the rest for OTPs.
// - Either way, once Resend says the daily quota is used up, bulk emails
//   stop for the rest of that day instead of hammering it.
const db = require('./db');

db.exec(`
CREATE TABLE IF NOT EXISTS bulk_email_log (
  day TEXT PRIMARY KEY,
  sent INTEGER NOT NULL DEFAULT 0,
  quota_hit INTEGER NOT NULL DEFAULT 0
);
`);

const separate = () => Boolean(process.env.BULK_RESEND_API_KEY);
const key = () => process.env.BULK_RESEND_API_KEY || process.env.RESEND_API_KEY || process.env.SMTP_PASS || '';
const sharedCap = () => parseInt(process.env.BULK_SHARED_DAILY_CAP, 10) || 60;
// Resend counts its daily quota per UTC day.
const today = () => new Date().toISOString().slice(0, 10);

function row() {
  return db.prepare('SELECT sent, quota_hit FROM bulk_email_log WHERE day = ?').get(today()) || { sent: 0, quota_hit: 0 };
}

function isConfigured() {
  return Boolean(key());
}

function isQuotaError(err) {
  return /quota|daily (email )?sending limit|rate.?limit|HTTP 429/i.test(String((err && err.message) || err || ''));
}

// How many more bulk emails may go out today (Infinity = no app-side cap).
function remainingToday() {
  const r = row();
  if (r.quota_hit) return 0;
  if (separate()) return Infinity;
  return Math.max(0, sharedCap() - r.sent);
}

function canSend() {
  return isConfigured() && remainingToday() > 0;
}

function fromAddress(fallback) {
  return process.env.BULK_FROM || fallback || process.env.SMTP_FROM || 'Akbar from ClassCoach <info@classcoach.in>';
}

class BulkPausedError extends Error {
  constructor(message) {
    super(message);
    this.code = 'BULK_PAUSED';
  }
}

// { to, subject, text, from?, replyTo?, headers? }
async function send({ to, subject, text, from, replyTo, headers }) {
  if (/\.invalid$/i.test(String(to || '').trim())) return { skipped: true }; // internal CampusOne rows
  if (!isConfigured()) throw new BulkPausedError('No Resend API key set for bulk email.');
  if (!canSend()) throw new BulkPausedError('Bulk email paused for today to keep room for signup emails.');
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: fromAddress(from),
      to: [to],
      ...(replyTo ? { reply_to: replyTo } : {}),
      subject,
      text,
      ...(headers ? { headers } : {})
    })
  });
  if (!res.ok) {
    let message = `HTTP ${res.status}`;
    try {
      const b = await res.json();
      if (b && b.message) message = b.message;
    } catch (e) {
      /* keep generic */
    }
    const err = new Error(message);
    if (res.status === 429 || isQuotaError(err)) {
      db.prepare('INSERT INTO bulk_email_log (day, quota_hit) VALUES (?, 1) ON CONFLICT(day) DO UPDATE SET quota_hit = 1').run(today());
      console.error(`[bulk mail] Resend quota reached — bulk emails paused until tomorrow (UTC): ${message}`);
      throw new BulkPausedError(message);
    }
    throw err;
  }
  db.prepare('INSERT INTO bulk_email_log (day, sent) VALUES (?, 1) ON CONFLICT(day) DO UPDATE SET sent = sent + 1').run(today());
}

// Called by lib/mailer.js when an OTP/alert email hits the quota on the
// shared key, so bulk emails don't keep eating into it.
function markQuotaHit() {
  if (separate()) return;
  db.prepare('INSERT INTO bulk_email_log (day, quota_hit) VALUES (?, 1) ON CONFLICT(day) DO UPDATE SET quota_hit = 1').run(today());
}

function status() {
  const r = row();
  return { separateKey: separate(), sentToday: r.sent, quotaHit: !!r.quota_hit, cap: separate() ? null : sharedCap(), remaining: remainingToday() };
}

module.exports = { send, markQuotaHit, canSend, isConfigured, isQuotaError, remainingToday, status, BulkPausedError };
