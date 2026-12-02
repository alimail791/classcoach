// Sends the signup code on WhatsApp through the Raise Academy bot (wa-bot, POST /internal/otp),
// alongside the email. The bot uses Meta's "otp_code" authentication template, so it reaches the
// teacher even if they never messaged us — and it doesn't depend on Resend's daily email quota.
//
// Needs WA_BOT_KEY (already set: the same secret the bot uses to call us). WA_BOT_URL defaults to
// https://bot.raiseacademy.in. Set WA_OTP=off to turn it off.

function enabled() {
  return Boolean(process.env.WA_BOT_KEY) && process.env.WA_OTP !== 'off';
}

function hasPhone(phone) {
  return /^[6-9]\d{9}$/.test(String(phone || '').replace(/\D/g, '').slice(-10));
}

async function sendWhatsAppOtp(phone, code) {
  if (!enabled()) return { ok: false, error: 'WhatsApp codes are off' };
  if (!hasPhone(phone)) return { ok: false, error: 'no valid Indian mobile number' };
  const base = (process.env.WA_BOT_URL || 'https://bot.raiseacademy.in').replace(/\/$/, '');
  try {
    const res = await fetch(`${base}/internal/otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-internal-key': process.env.WA_BOT_KEY },
      body: JSON.stringify({ product: 'classcoach', brand: 'ClassCoach', phone, code }),
      signal: AbortSignal.timeout(15000)
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || !body.ok) return { ok: false, error: body.error || `HTTP ${res.status}` };
    return { ok: true, via: body.via };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

module.exports = { enabled, hasPhone, sendWhatsAppOtp };
