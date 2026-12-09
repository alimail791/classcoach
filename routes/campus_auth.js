// CampusOne accounts on campus.classcoach.in (lib/campus/accounts.js):
//   /campus/login, /campus/signup, /campus/logout
//   /campus/forgot, /campus/reset/:token       set or reset a password by email link
//   /campus/team                                principal adds and removes staff
//   /campus/account                             your name, phone, password
const express = require('express');
const A = require('../lib/campus/accounts');
const { requireCampus, requirePrincipal } = require('../lib/campus/auth');
const mailer = require('../lib/mailer');

const router = express.Router();
const clean = (s, n) => String(s || '').trim().slice(0, n);
const safeNext = (n) => (/^\/(campus|cx|hire)(\/|$|\?)/.test(String(n || '')) && !String(n).startsWith('/campus/login') ? String(n) : '/campus');

// Wrong-password limit: 8 tries per network per 15 minutes.
const fails = new Map();
function tooMany(ip) {
  const now = Date.now();
  const list = (fails.get(ip) || []).filter((t) => now - t < 15 * 60 * 1000);
  fails.set(ip, list);
  return list.length >= 8;
}

function page(res, mode, extra = {}) {
  res.status(extra.error ? 400 : 200).render('campus_auth', { mode, error: null, notice: null, form: {}, next: '/campus', ...extra });
}

function signIn(req, account) {
  req.session.campusAccountId = account.id;
  require('../lib/db').prepare("UPDATE campus_accounts SET last_login_at = datetime('now') WHERE id = ?").run(account.id);
}

router.get('/campus/login', (req, res) => {
  if (req.session.campusAccountId && A.getAccount(req.session.campusAccountId)) return res.redirect(safeNext(req.query.next));
  page(res, 'login', { next: safeNext(req.query.next), notice: req.query.notice || null });
});

router.post('/campus/login', (req, res) => {
  const form = { email: clean(req.body.email, 160) };
  const next = safeNext(req.body.next);
  if (tooMany(req.ip)) return page(res, 'login', { form, next, error: 'Too many wrong tries. Please wait 15 minutes, or reset your password.' });
  const account = A.byEmail(form.email);
  if (!A.checkPassword(account, req.body.password)) {
    fails.get(req.ip).push(Date.now());
    return page(res, 'login', { form, next, error: account && !account.active ? 'This account has been switched off by your college. Ask your principal.' : 'Wrong email or password.' });
  }
  req.session.regenerate(() => {
    signIn(req, account);
    res.redirect(next);
  });
});

router.post('/campus/logout', (req, res) => {
  req.session.campusAccountId = null;
  res.redirect('/campus/login?notice=' + encodeURIComponent('You are logged out.'));
});

router.get('/campus/signup', (req, res) => page(res, 'signup'));

router.post('/campus/signup', (req, res) => {
  const b = req.body || {};
  const form = { college: clean(b.college, 140), city: clean(b.city, 60), name: clean(b.name, 100), title: clean(b.title, 80), email: clean(b.email, 160).toLowerCase(), phone: clean(b.phone, 20) };
  const fail = (error) => page(res, 'signup', { form, error });
  if (b.website) return fail('Please try again.'); // honeypot
  if (!form.college) return fail('Enter your college name.');
  if (!form.name) return fail('Enter your name.');
  if (!A.isEmail(form.email)) return fail('Enter a valid email address.');
  if (A.byEmail(form.email)) return fail('A CampusOne account with this email already exists. Log in instead, or reset your password.');
  if (String(b.password || '').length < 8) return fail('Choose a password of at least 8 characters.');
  const college = A.createCollege({ name: form.college, city: form.city });
  const account = A.createAccount({ collegeId: college.id, name: form.name, email: form.email, phone: form.phone, role: 'principal', title: form.title, password: b.password });
  if (process.env.ADMIN_NOTIFY_EMAIL && mailer.isConfigured()) {
    mailer
      .sendPlainEmail({
        to: process.env.ADMIN_NOTIFY_EMAIL,
        subject: `New CampusOne college: ${college.name}`,
        text: `${form.name}${form.title ? ` (${form.title})` : ''} signed up ${college.name}${form.city ? `, ${form.city}` : ''} on CampusOne.\nEmail: ${form.email}\nPhone: ${form.phone || '-'}`
      })
      .catch(() => {});
  }
  req.session.regenerate(() => {
    signIn(req, account);
    res.redirect('/campus?welcome=1');
  });
});

router.get('/campus/forgot', (req, res) => page(res, 'forgot'));

router.post('/campus/forgot', async (req, res) => {
  const email = clean(req.body.email, 160).toLowerCase();
  const account = A.byEmail(email);
  if (account && account.active && mailer.isConfigured()) {
    const link = A.issueResetLink(account.id);
    await mailer
      .sendPlainEmail({ to: account.email, subject: 'Reset your CampusOne password', text: `Hi ${account.name},\n\nOpen this link to choose a new CampusOne password (it works for 3 days):\n${link}\n\nIf you didn't ask for this, ignore this email.\n\nCampusOne · campus.classcoach.in` })
      .catch((e) => console.warn('[CampusOne] reset email failed:', e.message));
  }
  page(res, 'forgot', { notice: 'If that email has a CampusOne account, we have sent it a link to set a new password. Check your inbox and spam folder.' });
});

router.get('/campus/reset/:token', (req, res) => {
  const account = A.accountForReset(req.params.token);
  if (!account) return page(res, 'forgot', { error: 'This link has expired or was already used. Ask for a new one below.' });
  page(res, 'reset', { token: req.params.token, form: { email: account.email } });
});

router.post('/campus/reset/:token', (req, res) => {
  const account = A.accountForReset(req.params.token);
  if (!account) return page(res, 'forgot', { error: 'This link has expired or was already used. Ask for a new one below.' });
  if (String(req.body.password || '').length < 8) return page(res, 'reset', { token: req.params.token, form: { email: account.email }, error: 'Choose a password of at least 8 characters.' });
  A.setPassword(account.id, req.body.password);
  req.session.regenerate(() => {
    signIn(req, A.getAccount(account.id));
    res.redirect('/campus');
  });
});

// ---- team ------------------------------------------------------------------

function teamPage(req, res, extra = {}) {
  res.render('campus_team', { staff: A.staffOf(req.campus.college.id), me: req.campus.account, college: req.campus.college, error: null, invite: null, ...extra });
}

router.get('/campus/team', requireCampus, (req, res) => teamPage(req, res, { notice: req.query.notice || null }));

router.post('/campus/team', requirePrincipal, async (req, res) => {
  const b = req.body || {};
  try {
    const account = A.createAccount({ collegeId: req.campus.college.id, name: clean(b.name, 100) || 'Staff', email: b.email, phone: b.phone, role: 'staff', title: b.title });
    const link = A.issueResetLink(account.id);
    let emailed = false;
    if (mailer.isConfigured()) {
      emailed = await mailer
        .sendPlainEmail({
          to: account.email,
          subject: `${req.campus.account.name} added you to CampusOne for ${req.campus.college.name}`,
          text: `Hi ${account.name},\n\n${req.campus.account.name} added you to ${req.campus.college.name} on CampusOne, the campus career and placement platform.\n\nChoose your password here (the link works for 3 days):\n${link}\n\nAfter that, log in any time at ${A.CAMPUS_ORIGIN}/campus/login\n\nCampusOne`
        })
        .then(() => true)
        .catch(() => false);
    }
    teamPage(req, res, { invite: { name: account.name, email: account.email, phone: account.phone, link, emailed } });
  } catch (e) {
    teamPage(req, res, { error: e.message });
  }
});

router.post('/campus/team/:id/link', requirePrincipal, (req, res) => {
  const a = A.getAccount(Number(req.params.id));
  if (!a || a.college_id !== req.campus.college.id) return res.redirect('/campus/team');
  teamPage(req, res, { invite: { name: a.name, email: a.email, phone: a.phone, link: A.issueResetLink(a.id), emailed: false } });
});

router.post('/campus/team/:id/toggle', requirePrincipal, (req, res) => {
  const a = A.getAccount(Number(req.params.id));
  if (!a || a.college_id !== req.campus.college.id || a.id === req.campus.account.id) return res.redirect('/campus/team');
  A.setActive(a.id, !a.active);
  res.redirect('/campus/team?notice=' + encodeURIComponent(`${a.name} can ${a.active ? 'no longer' : 'now'} log in.`));
});

// ---- my account ---------------------------------------------------------------

router.get('/campus/account', requireCampus, (req, res) => res.render('campus_account', { me: req.campus.account, college: req.campus.college, notice: req.query.notice || null, error: null }));

router.post('/campus/account', requireCampus, (req, res) => {
  const db = require('../lib/db');
  const me = req.campus.account;
  const b = req.body || {};
  const fail = (error) => res.status(400).render('campus_account', { me, college: req.campus.college, notice: null, error });
  const name = clean(b.name, 100) || me.name;
  db.prepare('UPDATE campus_accounts SET name = ?, phone = ?, title = ? WHERE id = ?').run(name, clean(b.phone, 20), clean(b.title, 80), me.id);
  db.prepare('UPDATE teachers SET name = ? WHERE id = ?').run(name, me.teacher_id);
  if (me.role === 'principal' && clean(b.college, 140)) db.prepare('UPDATE campus_colleges SET name = ?, city = ? WHERE id = ?').run(clean(b.college, 140), clean(b.city, 60), me.college_id);
  if (b.new_password) {
    if (!A.checkPassword(me, b.current_password)) return fail('Your current password is wrong.');
    if (String(b.new_password).length < 8) return fail('Choose a new password of at least 8 characters.');
    A.setPassword(me.id, b.new_password);
  }
  res.redirect('/campus/account?notice=' + encodeURIComponent('Saved.'));
});

module.exports = router;
