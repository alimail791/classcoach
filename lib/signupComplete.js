// Marks a new teacher's signup as verified, whichever way they proved it
// (emailed code, Google sign-in, or a WhatsApp message from their number),
// and tells the owner about the new signup once.
const db = require('./db');
const mailer = require('./mailer');
const tracking = require('./tracking');
const { PLANS } = require('./plans');

function notifyAdminOfSignup(teacher, how) {
  if (!process.env.ADMIN_NOTIFY_EMAIL || !mailer.isConfigured()) return;
  const inst = teacher.institute_id ? db.prepare('SELECT name FROM institutes WHERE id = ?').get(teacher.institute_id) : null;
  const created = teacher.created_at ? new Date(String(teacher.created_at).replace(' ', 'T') + (String(teacher.created_at).includes('T') ? '' : 'Z')) : new Date();
  const text = [
    `A new teacher just registered on ClassCoach (verified by ${how}):`,
    '',
    `Name: ${teacher.name}`,
    `Email: ${teacher.email}`,
    `Phone: ${teacher.phone || '(not given yet)'}`,
    `Came from: ${teacher.signup_source || 'unknown'}`,
    inst ? `Institute: ${inst.name} (Institute Free Trial, 14 days)` : `Plan: ${PLANS.trial.name} (free trial)`,
    `Signed up: ${created.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}`
  ].join('\n');
  mailer
    .sendPlainEmail({ to: process.env.ADMIN_NOTIFY_EMAIL, subject: `New ClassCoach signup: ${teacher.name}`, text })
    .catch((err) => console.error('Admin signup notification failed to send:', err.message));
}

// how: 'email' | 'google' | 'whatsapp'. Email and Google prove the email
// address; WhatsApp proves the phone number.
function completeSignup(teacher, how) {
  const wasVerified = !!teacher.signup_verified;
  if (how === 'whatsapp') {
    db.prepare('UPDATE teachers SET signup_verified = 1, phone_verified = 1 WHERE id = ?').run(teacher.id);
  } else {
    db.prepare('UPDATE teachers SET signup_verified = 1, email_verified = 1, email_otp = NULL, email_otp_expires = NULL, email_otp_attempts = 0 WHERE id = ?').run(teacher.id);
  }
  if (!wasVerified) {
    notifyAdminOfSignup(teacher, how);
    tracking.markVerified(teacher.id, teacher.email);
    console.log(`[Signup] verified by ${how}: teacher ${teacher.id}`);
  }
  return !wasVerified;
}

module.exports = { completeSignup };
