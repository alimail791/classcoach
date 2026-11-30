// "Continue with Google" for teachers. Uses Google Identity Services in
// redirect mode: Google posts a signed ID token to /auth/google/callback.
// We check the token with Google's tokeninfo endpoint (no extra package).
// Switched off unless GOOGLE_CLIENT_ID is set.
const CLIENT_ID = () => process.env.GOOGLE_CLIENT_ID || '';

function enabled() {
  return Boolean(CLIENT_ID());
}

async function verifyIdToken(credential) {
  if (!credential || typeof credential !== 'string' || credential.length > 4096) throw new Error('missing token');
  const res = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`);
  if (!res.ok) throw new Error(`tokeninfo ${res.status}`);
  const p = await res.json();
  if (p.aud !== CLIENT_ID()) throw new Error('token is for another app');
  if (!['accounts.google.com', 'https://accounts.google.com'].includes(p.iss)) throw new Error('bad issuer');
  if (!p.exp || Number(p.exp) * 1000 < Date.now()) throw new Error('token expired');
  if (p.email_verified !== true && p.email_verified !== 'true') throw new Error('Google email not verified');
  return { email: String(p.email || '').toLowerCase().trim(), name: String(p.name || p.given_name || '').trim(), googleId: String(p.sub || '') };
}

// The callback is a cross-site POST from Google, so the browser doesn't send
// our (SameSite=Lax) session cookie with it. The callback hands the checked
// identity over through a one-time ticket to a normal GET, where the
// visitor's own session (with their ?ref and ?next) is available again.
const tickets = new Map();
function makeTicket(identity) {
  const id = require('crypto').randomBytes(18).toString('hex');
  tickets.set(id, { identity, at: Date.now() });
  for (const [k, v] of tickets) if (Date.now() - v.at > 5 * 60 * 1000) tickets.delete(k);
  return id;
}
function takeTicket(id) {
  const t = tickets.get(String(id || ''));
  if (!t) return null;
  tickets.delete(id);
  return Date.now() - t.at > 5 * 60 * 1000 ? null : t.identity;
}

module.exports = { enabled, clientId: CLIENT_ID, verifyIdToken, makeTicket, takeTicket };
