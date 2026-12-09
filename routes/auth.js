const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const db = require('../lib/db');
const { requireTeacher } = require('../lib/auth');
const { PLANS, trialExpiryFromNow, trackEnabled } = require('../lib/plans');
const mailer = require('../lib/mailer');
const waOtp = require('../lib/waOtp');
const { createInstitute } = require('../lib/institutes');
const signupGuard = require('../lib/signupGuard');
const tracking = require('../lib/tracking');
const google = require('../lib/googleAuth');
const { completeSignup } = require('../lib/signupComplete');

const router = express.Router();

// Every render of the signup form carries a fresh signed "form loaded" token.
router.use('/signup', (req, res, next) => {
  res.locals.signupFormToken = signupGuard.issueFormToken();
  next();
});

function generateOtp() {
  return String(crypto.randomInt(0, 1000000)).padStart(6, '0');
}

const OTP_TTL_MS = 10 * 60 * 1000;
const RESEND_COOLDOWN_MS = 30 * 1000;

function otpStillValid(t) {
  return Boolean(t.email_otp && t.email_otp_expires && new Date(t.email_otp_expires) > new Date());
}

// Expiry is always "sent + 10 min", so time since the last send is
// 10 min minus what's left.
function msSinceOtpSent(t) {
  if (!t.email_otp_expires) return Infinity;
  return OTP_TTL_MS - (new Date(t.email_otp_expires) - new Date());
}

// The code goes out by email AND on WhatsApp (when we have their mobile), so
// a full inbox, spam folder or Resend's daily quota never blocks a signup.
function sendOtp(to, name, otp, phone) {
  if (mailer.isConfigured()) {
    mailer.sendOtpEmail({ to, name, otp }).catch((err) => console.error('OTP email failed to send:', err.message));
  } else {
    console.log(`[Signup OTP] Email not configured. Code for ${to}: ${otp}`);
  }
  if (phone && waOtp.enabled()) {
    waOtp.sendWhatsAppOtp(phone, otp).then((r) => {
      if (r.ok) console.log(`[Signup OTP] WhatsApp code sent (${r.via}) for ${to}`);
      else console.error(`[Signup OTP] WhatsApp code failed for ${to}: ${r.error}`);
    });
  }
}

// A repeat submit of the signup form for an account that is still waiting
// for its code: update their details, keep the same code, and only re-send
// it if the last email went out more than 30 seconds ago.
function resumeUnverifiedSignup(req, res, existing, { name, phone, password, examTrack, accountType, instituteName }) {
  const email = String(existing.email || req.body.email).toLowerCase().trim();
  db.prepare('UPDATE teachers SET name = ?, phone = ?, password_hash = ?, exam_track = ? WHERE id = ?').run(
    name.trim(),
    phone.trim(),
    bcrypt.hashSync(password, 10),
    examTrack,
    existing.id
  );
  if (accountType === 'institute' && !existing.institute_id) createInstitute(existing.id, instituteName);
  const token = crypto.randomBytes(16).toString('hex');
  db.prepare('UPDATE teachers SET session_token = ? WHERE id = ?').run(token, existing.id);
  req.session.sessionToken = token;
  req.session.teacherId = existing.id;
  if (msSinceOtpSent(existing) > RESEND_COOLDOWN_MS) {
    db.prepare('UPDATE teachers SET email_otp_expires = ? WHERE id = ?').run(new Date(Date.now() + OTP_TTL_MS).toISOString(), existing.id);
    sendOtp(email, name.trim(), existing.email_otp, phone.trim());
  }
  console.log(`[Signup] Repeat submit for unverified ${email} — kept the same code`);
  res.redirect('/verify-otp');
}

// Pages a landing page may send a new teacher to after signup (?next=/career).
const AFTER_SIGNUP = ['/career', '/papers', '/campus', '/question-papers/claim'];
// Pages a landing page may send a returning teacher to after login (?next=/campus).
const AFTER_LOGIN = ['/campus'];

// Settings the signup page needs to draw the "Continue with Google" button.
function googleView(req) {
  if (!google.enabled()) return { googleClientId: '', googleLoginUri: '' };
  const host = req.get('host');
  return { googleClientId: google.clientId(), googleLoginUri: `https://${host}/auth/google/callback` };
}

router.get('/signup', (req, res) => {
  tracking.event(req, 'signup_view');
  if (AFTER_SIGNUP.includes(req.query.next)) req.session.afterSignup = req.query.next;
  // Kept for "Continue with Google", which can't carry form fields.
  if (req.query.ref) req.session.signupRef = String(req.query.ref).slice(0, 40);
  if (req.query.track === 'neet_jee') req.session.signupTrack = 'neet_jee';
  if (req.query.region === 'us') req.session.signupRegion = 'us';
  res.render('signup', {
    ...googleView(req),
    error: req.query.google === 'failed' ? 'Google sign-in didn\'t work just now. Please try again, or sign up with your email below.' : null,
    refCode: req.query.ref || '',
    track: req.query.track === 'neet_jee' ? 'neet_jee' : 'general',
    accountType: req.query.type === 'institute' ? 'institute' : 'teacher',
    instituteName: '',
    form: {},
    region: req.session.signupRegion || ''
  });
});

router.post('/signup', (req, res) => {
  const { name, email, phone, password, ref } = req.body;
  const accountType = req.body.account_type === 'institute' ? 'institute' : 'teacher';
  const instituteName = String(req.body.institute_name || '').trim().slice(0, 120);
  const examTrack = accountType === 'institute' || (trackEnabled() && req.body.exam_track === 'neet_jee') ? 'neet_jee' : 'general';
  const again = (error, { record = true } = {}) => {
    // Keep real people who hit an error (not bots) so they can be followed up.
    if (record && (email || phone)) tracking.recordAttempt(req, { name, email, phone, accountType, status: 'failed', error });
    // Keep what they typed (never the password) so an error doesn't wipe the form.
    const form = { name: String(name || '').slice(0, 120), email: String(email || '').slice(0, 200), phone: String(phone || '').slice(0, 30) };
    return res.render('signup', { ...googleView(req), error, refCode: ref || '', track: examTrack, accountType, instituteName, form, region: req.session.signupRegion || '' });
  };
  signupGuard.cleanupUnverified();
  const blocked = signupGuard.checkSignup(req);
  if (blocked) {
    console.log(`[Signup blocked] ${blocked} ip=${req.ip} email=${String(email || '').slice(0, 80)}`);
    return again(blocked === 'ip-limit'
      ? 'Too many signups from this network. Please try again in an hour, or WhatsApp us on +91 94434 24064.'
      : 'Please check your details and try again. Use your real name.', { record: blocked === 'ip-limit' });
  }
  if (!name || !email || !phone || !password) return again('All fields are required, including phone number.');
  // Indian sign-ups: catch a mistyped number here (it gets the WhatsApp code), instead of a
  // silent "no valid Indian mobile number" later. +91 / 0 / spaces are fine; other +country
  // codes and US sign-ups are left as typed (they verify by email).
  const phoneDigits = String(phone).replace(/\D/g, '');
  const foreign = /^\s*(\+|00)/.test(phone) && !/^(00)?91/.test(phoneDigits);
  const indianOk = waOtp.hasPhone(phone) && phoneDigits.length >= 10 && phoneDigits.length <= 14;
  if (req.session.signupRegion !== 'us' && !foreign && !indianOk) {
    return again('Enter a valid 10-digit mobile number (for example 98765 43210). Your sign-up code comes on WhatsApp.');
  }
  if (accountType === 'institute' && !instituteName) return again('Enter your institute or coaching centre name.');
  const existing = db
    .prepare('SELECT id, signup_verified, has_purchased, institute_id, email_otp, email_otp_expires FROM teachers WHERE email = ?')
    .get(email.toLowerCase().trim());
  if (existing && !existing.signup_verified && !existing.has_purchased && otpStillValid(existing)) {
    // Same person submitted the form again (double tap, or went back and
    // re-sent it) while their code is still valid. Keep the SAME code so the
    // email they already have keeps working — a new code here made the first
    // email's code "incorrect" and people gave up.
    return resumeUnverifiedSignup(req, res, existing, { name, phone, password, examTrack, accountType, instituteName });
  }
  if (existing && !existing.signup_verified && !existing.has_purchased) {
    // They signed up earlier but never entered the OTP and the code has
    // expired. Let them start again instead of being stuck behind
    // "account already exists".
    signupGuard.removeUnverified(existing.id);
  } else if (existing) {
    return again('An account with that email already exists. Please log in, or use "Forgot password".');
  }
  const hash = bcrypt.hashSync(password, 10);
  const trial = PLANS.trial;
  const otp = generateOtp();
  const otpExpires = new Date(Date.now() + 10 * 60 * 1000).toISOString(); // 10 minutes

  let referredByTeacherId = null;
  if (ref && ref.trim()) {
    const referrer = db.prepare('SELECT id FROM teachers WHERE referral_code = ?').get(ref.trim());
    if (referrer) referredByTeacherId = referrer.id;
  }

  const referralCode = newReferralCode(name);

  const info = db
    .prepare(
      `INSERT INTO teachers
       (name, email, phone, password_hash, plan, max_students, ai_limit_monthly, plan_expires_at, referral_code, referred_by_teacher_id, signup_verified, email_otp, email_otp_expires, exam_track)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`
    )
    .run(
      name.trim(),
      email.toLowerCase().trim(),
      phone.trim(),
      hash,
      trial.id,
      trial.max_students,
      trial.ai_limit_monthly,
      trialExpiryFromNow(),
      referralCode,
      referredByTeacherId,
      otp,
      otpExpires,
      examTrack
    );
  if (accountType === 'institute') createInstitute(Number(info.lastInsertRowid), instituteName);
  const source = tracking.sourceLabel(req);
  db.prepare('UPDATE teachers SET signup_source = ? WHERE id = ?').run(source, Number(info.lastInsertRowid));
  tracking.recordAttempt(req, { teacherId: Number(info.lastInsertRowid), name, email, phone, accountType, status: 'started' });
  const signupToken = require('crypto').randomBytes(16).toString('hex');
  db.prepare('UPDATE teachers SET session_token = ? WHERE id = ?').run(signupToken, info.lastInsertRowid);
  req.session.sessionToken = signupToken;
  req.session.teacherId = info.lastInsertRowid;

  sendOtp(email.toLowerCase().trim(), name.trim(), otp, phone.trim());

  res.redirect('/verify-otp');
});

// A referral code needs to be unique and stable — base it on the name,
// retrying with a fresh random suffix on the rare collision.
function newReferralCode(name) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const base = String(name || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 10) || 'teacher';
    const candidate = `${base}${crypto.randomInt(1000, 9999)}`;
    if (!db.prepare('SELECT id FROM teachers WHERE referral_code = ?').get(candidate)) return candidate;
  }
  return undefined;
}

const MAX_OTP_ATTEMPTS = 5;

router.get('/verify-otp', (req, res) => {
  if (!req.session.teacherId) return res.redirect('/login');
  const teacher = db.prepare('SELECT * FROM teachers WHERE id = ?').get(req.session.teacherId);
  if (!teacher) return res.redirect('/login');
  if (teacher.signup_verified && teacher.email_verified) return res.redirect('/dashboard');
  res.render('verify_otp', verifyView(teacher, { error: null, resent: req.query.resent || null }));
});

// What the verify page needs. A brand-new signup (not yet verified) can also
// verify by sending one WhatsApp message from the phone number they gave:
// the WhatsApp bot tells us (routes/internal.js) and the page moves on by itself.
function verifyView(teacher, extra) {
  const pending = !teacher.signup_verified;
  const waNumber = process.env.WA_DISPLAY_CLASSCOACH || '919443424064';
  const waText = 'Hi ClassCoach, please VERIFY my account';
  return {
    email: teacher.email,
    pending,
    phone: teacher.phone || '',
    waCodeSent: pending && waOtp.enabled() && waOtp.hasPhone(teacher.phone),
    waLink: pending && teacher.phone && process.env.WA_BOT_KEY ? `https://wa.me/${waNumber}?text=${encodeURIComponent(waText)}` : '',
    ...extra
  };
}

// Polled by the verify page so a WhatsApp verification carries on by itself.
router.get('/verify-otp/status', (req, res) => {
  res.set('Cache-Control', 'no-store');
  if (!req.session.teacherId) return res.json({ verified: false });
  const t = db.prepare('SELECT signup_verified FROM teachers WHERE id = ?').get(req.session.teacherId);
  res.json({ verified: !!(t && t.signup_verified) });
});

router.get('/verify-otp/done', (req, res) => {
  if (!req.session.teacherId) return res.redirect('/login');
  const t = db.prepare('SELECT signup_verified FROM teachers WHERE id = ?').get(req.session.teacherId);
  if (!t || !t.signup_verified) return res.redirect('/verify-otp');
  const next = AFTER_SIGNUP.includes(req.session.afterSignup) ? req.session.afterSignup : '/dashboard';
  req.session.afterSignup = null;
  res.redirect(next);
});

router.post('/verify-otp', (req, res) => {
  if (!req.session.teacherId) return res.redirect('/login');
  const teacher = db.prepare('SELECT * FROM teachers WHERE id = ?').get(req.session.teacherId);
  if (!teacher) return res.redirect('/login');

  // Accept pasted codes like "123 456" or "123-456".
  const code = String(req.body.code || '').replace(/\D/g, '');
  const valid =
    teacher.email_otp &&
    code === teacher.email_otp &&
    teacher.email_otp_expires &&
    new Date(teacher.email_otp_expires) > new Date();

  if (!valid) {
    const attempts = (teacher.email_otp_attempts || 0) + 1;
    if (teacher.email_otp && attempts >= MAX_OTP_ATTEMPTS) {
      db.prepare('UPDATE teachers SET email_otp = NULL, email_otp_expires = NULL, email_otp_attempts = 0 WHERE id = ?').run(teacher.id);
      return res.render('verify_otp', verifyView(teacher, { error: 'Too many wrong codes. For your security that code is cancelled. Tap "Resend code" below.', resent: null }));
    }
    if (teacher.email_otp) db.prepare('UPDATE teachers SET email_otp_attempts = ? WHERE id = ?').run(attempts, teacher.id);
    return res.render('verify_otp', verifyView(teacher, { error: 'That code is incorrect or has expired. Request a new one below.', resent: null }));
  }

  completeSignup(teacher, 'email');
  const next = AFTER_SIGNUP.includes(req.session.afterSignup) ? req.session.afterSignup : '/dashboard';
  req.session.afterSignup = null;
  res.redirect(next);
});

router.post('/verify-otp/resend', (req, res) => {
  if (!req.session.teacherId) return res.redirect('/login');
  const teacher = db.prepare('SELECT * FROM teachers WHERE id = ?').get(req.session.teacherId);
  if (!teacher) return res.redirect('/login');

  // A fresh 10-minute code always resets the expiry, so this also doubles
  // as the cooldown check: if the last one was sent under 30 seconds ago,
  // more than 9.5 minutes will still be left on it.
  const msRemaining = teacher.email_otp_expires ? new Date(teacher.email_otp_expires) - new Date() : 0;
  if (msRemaining > 9.5 * 60 * 1000) {
    return res.render('verify_otp', verifyView(teacher, { error: 'Please wait a few seconds before requesting another code.', resent: null }));
  }

  // Re-send the SAME code while it is still valid, so a slow first email
  // still works when it finally arrives. Only make a new code once the old
  // one has expired or was cancelled after too many wrong tries.
  const otp = otpStillValid(teacher) ? teacher.email_otp : generateOtp();
  const otpExpires = new Date(Date.now() + OTP_TTL_MS).toISOString();
  db.prepare('UPDATE teachers SET email_otp = ?, email_otp_expires = ?, email_otp_attempts = 0 WHERE id = ?').run(otp, otpExpires, teacher.id);
  sendOtp(teacher.email, teacher.name, otp, teacher.signup_verified ? '' : teacher.phone);

  res.redirect('/verify-otp?resent=1');
});

router.get('/forgot-password', (req, res) => {
  res.render('forgot_password', { error: null, sent: false });
});

router.post('/forgot-password', async (req, res) => {
  const email = (req.body.email || '').toLowerCase().trim();
  const teacher = db.prepare('SELECT * FROM teachers WHERE email = ?').get(email);

  // Always show the same "sent" message whether or not the account exists —
  // otherwise this form could be used to check which emails have accounts.
  if (!teacher) {
    return res.render('forgot_password', { error: null, sent: true });
  }

  const token = crypto.randomBytes(20).toString('hex');
  const expires = new Date(Date.now() + 60 * 60 * 1000).toISOString(); // 1 hour
  db.prepare('UPDATE teachers SET password_reset_token = ?, password_reset_expires = ? WHERE id = ?').run(
    token,
    expires,
    teacher.id
  );

  if (mailer.isConfigured()) {
    const resetUrl = `${req.protocol}://${req.get('host')}/reset-password/${token}`;
    try {
      await mailer.sendPasswordResetEmail({ to: teacher.email, name: teacher.name, resetUrl });
    } catch (err) {
      console.error('Password reset email failed to send:', err.message);
    }
  } else {
    console.log(`[Password reset] Email not configured. Reset link for ${teacher.email}: /reset-password/${token}`);
  }

  res.render('forgot_password', { error: null, sent: true });
});

router.get('/reset-password/:token', (req, res) => {
  const teacher = db.prepare('SELECT * FROM teachers WHERE password_reset_token = ?').get(req.params.token);
  if (!teacher || !teacher.password_reset_expires || new Date(teacher.password_reset_expires) < new Date()) {
    return res.render('reset_password', { error: 'This reset link is invalid or has expired. Request a new one.', token: null });
  }
  res.render('reset_password', { error: null, token: req.params.token });
});

router.post('/reset-password/:token', (req, res) => {
  const teacher = db.prepare('SELECT * FROM teachers WHERE password_reset_token = ?').get(req.params.token);
  if (!teacher || !teacher.password_reset_expires || new Date(teacher.password_reset_expires) < new Date()) {
    return res.render('reset_password', { error: 'This reset link is invalid or has expired. Request a new one.', token: null });
  }
  const { password } = req.body;
  if (!password || password.length < 6) {
    return res.render('reset_password', { error: 'Password must be at least 6 characters.', token: req.params.token });
  }
  const hash = bcrypt.hashSync(password, 10);
  db.prepare('UPDATE teachers SET password_hash = ?, password_reset_token = NULL, password_reset_expires = NULL WHERE id = ?').run(
    hash,
    teacher.id
  );
  res.render('login', { ...googleView(req), error: null, justReset: true });
});

const MOVED_MSG = 'You were signed out because this account was logged in on another device. Log in again to continue here.';

// Shared by the teacher login (/login) and the institute login (/institute/login).
function handleLogin(req, res, view) {
  const { email, password } = req.body;
  const teacher = db.prepare('SELECT * FROM teachers WHERE email = ?').get((email || '').toLowerCase().trim());
  if (!teacher || !bcrypt.compareSync(password || '', teacher.password_hash)) {
    // A CampusOne (college) account isn't a ClassCoach login: point them there.
    const campusAcc = !teacher && require('../lib/campus/accounts').byEmail(email);
    const error = campusAcc ? 'This email is a CampusOne college account. Log in at campus.classcoach.in instead.' : 'Incorrect email or password.';
    return res.render(view, { ...googleView(req), error, email: email || '' });
  }
  if (!teacher.active) {
    const msg = teacher.institute_id && teacher.institute_role === 'teacher'
      ? 'This login has been deactivated by your institute admin. Please contact them.'
      : 'This account has been deactivated. Contact support if you believe this is a mistake.';
    return res.render(view, { ...googleView(req), error: msg, email: email || '' });
  }
  const token = require('crypto').randomBytes(16).toString('hex');
  db.prepare('UPDATE teachers SET session_token = ? WHERE id = ?').run(token, teacher.id);
  req.session.teacherId = teacher.id;
  req.session.sessionToken = token;
  // Institute admins land on their institute page when they use the institute login.
  if (AFTER_LOGIN.includes(req.session.afterLogin)) {
    const to = req.session.afterLogin;
    req.session.afterLogin = null;
    return res.redirect(to);
  }
  if (view === 'institute_login' && teacher.institute_id && teacher.institute_role === 'owner') return res.redirect('/institute');
  res.redirect('/dashboard');
}

router.get('/login', (req, res) => {
  if (AFTER_LOGIN.includes(req.query.next)) {
    if (req.session.teacherId) return res.redirect(req.query.next);
    req.session.afterLogin = req.query.next;
  }
  res.render('login', { ...googleView(req), error: req.query.moved ? MOVED_MSG : null, campus: req.session.afterLogin === '/campus' });
});

router.post('/login', (req, res) => handleLogin(req, res, 'login'));

router.get('/institute/login', (req, res) => {
  if (req.session.teacherId) {
    const t = db.prepare('SELECT institute_id, institute_role, active FROM teachers WHERE id = ?').get(req.session.teacherId);
    if (t && t.active) return res.redirect(t.institute_id && t.institute_role === 'owner' ? '/institute' : '/dashboard');
  }
  res.render('institute_login', { error: req.query.moved ? MOVED_MSG : null, email: '' });
});

router.post('/institute/login', (req, res) => handleLogin(req, res, 'institute_login'));

router.post('/logout', (req, res) => {
  const t = req.session.teacherId ? db.prepare('SELECT institute_id FROM teachers WHERE id = ?').get(req.session.teacherId) : null;
  req.session.teacherId = null;
  if (req.body && req.body.to === 'signup') return res.redirect('/signup');
  res.redirect(t && t.institute_id ? '/institute/login' : '/login');
});

// Old link-based verification is kept only as a harmless fallback for any
// email already sent before the switch to OTP — new sends always use a code.
router.get('/verify-email/:token', (req, res) => {
  const teacher = db.prepare('SELECT * FROM teachers WHERE email_verify_token = ?').get(req.params.token);
  if (!teacher) return res.status(404).send('This verification link is not valid — it may have already been used.');
  db.prepare('UPDATE teachers SET email_verified = 1, email_verify_token = NULL WHERE id = ?').run(teacher.id);
  if (req.session.teacherId === teacher.id) return res.redirect('/dashboard?verified=1');
  res.send('<p>Email verified! You can close this tab and log in.</p><a href="/login">Go to login</a>');
});

router.post('/settings/resend-verification', requireTeacher, async (req, res) => {
  if (req.teacher.email_verified) return res.redirect('/settings');

  const otp = generateOtp();
  const otpExpires = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  db.prepare('UPDATE teachers SET email_otp = ?, email_otp_expires = ?, email_otp_attempts = 0 WHERE id = ?').run(otp, otpExpires, req.teacher.id);

  try {
    await mailer.sendOtpEmail({ to: req.teacher.email, name: req.teacher.name, otp });
  } catch (err) {
    return res.redirect(`/settings?verification_error=${encodeURIComponent(err.message)}`);
  }
  res.redirect('/verify-otp?resent=1');
});

router.get('/settings', requireTeacher, (req, res) => {
  // Refer & earn moved to the dashboard — see routes/dashboard.js.
  res.render('settings', {
    teacher: req.teacher,
    error: null,
    saved: req.query.saved || null,
    verificationSent: req.query.verification_sent || null,
    verificationError: req.query.verification_error || null
  });
});

router.post('/settings', requireTeacher, (req, res) => {
  const { name, email, phone } = req.body;
  if (!name || !email) {
    return res.render('settings', { teacher: req.teacher, error: 'Name and email are required.', saved: null, verificationSent: null, verificationError: null });
  }
  const existing = db.prepare('SELECT id FROM teachers WHERE email = ? AND id != ?').get(email.toLowerCase().trim(), req.teacher.id);
  if (existing) {
    return res.render('settings', { teacher: req.teacher, error: 'Another account already uses that email.', saved: null, verificationSent: null, verificationError: null });
  }

  const emailChanged = email.toLowerCase().trim() !== req.teacher.email;
  if (emailChanged) {
    // A changed email needs to be re-verified — clear the old status and
    // send a fresh OTP automatically if email sending is configured. This
    // only resets email_verified, never signup_verified, so it can never
    // re-trigger the hard signup gate in requireTeacher.
    const otp = generateOtp();
    const otpExpires = new Date(Date.now() + 10 * 60 * 1000).toISOString();
    db.prepare(
      'UPDATE teachers SET name = ?, email = ?, phone = ?, email_verified = 0, email_otp = ?, email_otp_expires = ?, email_otp_attempts = 0 WHERE id = ?'
    ).run(name.trim(), email.toLowerCase().trim(), (phone || '').trim(), otp, otpExpires, req.teacher.id);
    if (mailer.isConfigured()) {
      mailer.sendOtpEmail({ to: email.toLowerCase().trim(), name: name.trim(), otp }).catch(() => {});
    } else {
      console.log(`[Settings OTP] Email not configured. Code for ${email.toLowerCase().trim()}: ${otp}`);
    }
  } else {
    db.prepare('UPDATE teachers SET name = ?, email = ?, phone = ? WHERE id = ?').run(
      name.trim(),
      email.toLowerCase().trim(),
      (phone || '').trim(),
      req.teacher.id
    );
  }
  // A new phone number has to be confirmed on WhatsApp again.
  const digits = (p) => String(p || '').replace(/\D/g, '').slice(-10);
  if (digits(phone) !== digits(req.teacher.phone)) db.prepare('UPDATE teachers SET phone_verified = 0 WHERE id = ?').run(req.teacher.id);
  res.redirect('/settings?saved=profile');
});

router.post('/settings/password', requireTeacher, (req, res) => {
  const { current_password, new_password } = req.body;
  if (!bcrypt.compareSync(current_password || '', req.teacher.password_hash)) {
    return res.render('settings', { teacher: req.teacher, error: 'Current password is incorrect.', saved: null, verificationSent: null, verificationError: null });
  }
  if (!new_password || new_password.length < 6) {
    return res.render('settings', { teacher: req.teacher, error: 'New password must be at least 6 characters.', saved: null, verificationSent: null, verificationError: null });
  }
  const hash = bcrypt.hashSync(new_password, 10);
  db.prepare('UPDATE teachers SET password_hash = ?, must_change_password = 0 WHERE id = ?').run(hash, req.teacher.id);
  res.redirect('/settings?saved=password');
});

// ---- Continue with Google -------------------------------------------------

router.post('/auth/google/callback', async (req, res) => {
  if (!google.enabled()) return res.redirect('/signup');
  // Google's double-submit CSRF cookie, checked when the browser sent it.
  const cookieCsrf = (String(req.headers.cookie || '').match(/(?:^|;\s*)g_csrf_token=([^;]+)/) || [])[1];
  if (cookieCsrf && cookieCsrf !== req.body.g_csrf_token) {
    console.warn('[Google] CSRF token mismatch');
    return res.redirect('/signup?google=failed');
  }
  try {
    const identity = await google.verifyIdToken(req.body.credential);
    res.redirect(303, `/auth/google/finish?t=${google.makeTicket(identity)}`);
  } catch (err) {
    console.warn('[Google] sign-in failed:', err.message);
    res.redirect('/signup?google=failed');
  }
});

function startSession(req, teacherId) {
  const token = crypto.randomBytes(16).toString('hex');
  db.prepare('UPDATE teachers SET session_token = ? WHERE id = ?').run(token, teacherId);
  req.session.teacherId = teacherId;
  req.session.sessionToken = token;
}

router.get('/auth/google/finish', (req, res) => {
  const identity = google.takeTicket(req.query.t);
  if (!identity || !identity.email) return res.redirect('/signup?google=failed');
  let teacher = db.prepare('SELECT * FROM teachers WHERE email = ?').get(identity.email);

  if (teacher) {
    if (!teacher.active) {
      return res.render('login', { ...googleView(req), error: 'This account has been deactivated. Contact support if you believe this is a mistake.' });
    }
    // Google has proved this email, so a signup still waiting for its code is done.
    if (!teacher.signup_verified || !teacher.email_verified) completeSignup(teacher, 'google');
    startSession(req, teacher.id);
    console.log(`[Google] login: teacher ${teacher.id}`);
  } else {
    const name = identity.name || identity.email.split('@')[0];
    const trial = PLANS.trial;
    let referredBy = null;
    if (req.session.signupRef) {
      const r = db.prepare('SELECT id FROM teachers WHERE referral_code = ?').get(req.session.signupRef);
      if (r) referredBy = r.id;
    }
    const examTrack = trackEnabled() && req.session.signupTrack === 'neet_jee' ? 'neet_jee' : 'general';
    const info = db
      .prepare(
        `INSERT INTO teachers
         (name, email, phone, password_hash, plan, max_students, ai_limit_monthly, plan_expires_at, referral_code, referred_by_teacher_id, signup_verified, email_verified, exam_track)
         VALUES (?, ?, '', ?, ?, ?, ?, ?, ?, ?, 0, 0, ?)`
      )
      .run(
        name.slice(0, 120),
        identity.email,
        // They log in with Google; "Forgot password" sets a password if they ever want one.
        bcrypt.hashSync(crypto.randomBytes(24).toString('hex'), 10),
        trial.id,
        trial.max_students,
        trial.ai_limit_monthly,
        trialExpiryFromNow(),
        newReferralCode(name),
        referredBy,
        examTrack
      );
    const id = Number(info.lastInsertRowid);
    db.prepare('UPDATE teachers SET signup_source = ? WHERE id = ?').run(tracking.sourceLabel(req), id);
    tracking.recordAttempt(req, { teacherId: id, name, email: identity.email, phone: '', accountType: 'teacher', status: 'started' });
    teacher = db.prepare('SELECT * FROM teachers WHERE id = ?').get(id);
    completeSignup(teacher, 'google');
    startSession(req, id);
    req.session.signupRef = null;
    req.session.signupTrack = null;
    console.log(`[Google] new signup: teacher ${id}`);
  }

  // A phone number is needed for WhatsApp class results and alerts.
  teacher = db.prepare('SELECT phone FROM teachers WHERE id = ?').get(req.session.teacherId);
  if (!teacher.phone) return res.redirect('/welcome/phone');
  const next = AFTER_SIGNUP.includes(req.session.afterSignup) ? req.session.afterSignup
    : AFTER_LOGIN.includes(req.session.afterLogin) ? req.session.afterLogin : '/dashboard';
  req.session.afterSignup = null;
  req.session.afterLogin = null;
  res.redirect(next);
});

router.get('/welcome/phone', requireTeacher, (req, res) => {
  if (req.teacher.phone) return res.redirect('/dashboard');
  res.render('welcome_phone', { name: req.teacher.name, error: null, phone: '' });
});

router.post('/welcome/phone', requireTeacher, (req, res) => {
  const phone = String(req.body.phone || '').trim().slice(0, 30);
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 10) {
    return res.render('welcome_phone', { name: req.teacher.name, error: 'Enter your 10-digit mobile number.', phone });
  }
  db.prepare('UPDATE teachers SET phone = ? WHERE id = ?').run(phone, req.teacher.id);
  db.prepare("UPDATE signup_attempts SET phone = ? WHERE teacher_id = ? AND (phone IS NULL OR phone = '')").run(phone, req.teacher.id);
  const next = AFTER_SIGNUP.includes(req.session.afterSignup) ? req.session.afterSignup
    : AFTER_LOGIN.includes(req.session.afterLogin) ? req.session.afterLogin : '/dashboard';
  req.session.afterSignup = null;
  req.session.afterLogin = null;
  res.redirect(next);
});

module.exports = router;
module.exports.googleView = googleView;
