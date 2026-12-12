const express = require('express');
const crypto = require('crypto');
const db = require('../lib/db');
const { requireAdminSession } = require('../lib/auth');
const { getUsage, currentMonth } = require('../lib/usage');
const { PLANS, getPlan, addMonths, daysUntil, isPlanActive, isTrialPlan, durationLabel } = require('../lib/plans');
const { getInstitute, setInstitutePlan, teacherSeatsUsed } = require('../lib/institutes');
const mailer = require('../lib/mailer');

const careerSeats = require('../lib/career/seats');
const { clearSocialProofCache } = require('../lib/socialProof');

const router = express.Router();

// --- Admin login: a completely separate credential from teacher accounts ---

const { notify } = require('../lib/notifications');
const { markPurchasedAndCheckReferral } = require('../lib/referrals');

router.get('/admin/login', (req, res) => {
  res.render('admin_login', { error: null });
});

// Wrong-password limit: 5 wrong tries from one network within 15 minutes
// locks that network out of the admin login for 30 minutes. The owner is
// emailed (at most once an hour) when a network gets locked.
const ADMIN_MAX_FAILS = 5;
const ADMIN_FAIL_WINDOW_MS = 15 * 60 * 1000;
const ADMIN_LOCK_MS = 30 * 60 * 1000;
const adminFails = new Map(); // ip -> { times: [], lockedUntil }
let lastLockAlert = 0;

function adminLockState(ip) {
  const now = Date.now();
  const rec = adminFails.get(ip) || { times: [], lockedUntil: 0 };
  rec.times = rec.times.filter((t) => now - t < ADMIN_FAIL_WINDOW_MS);
  adminFails.set(ip, rec);
  if (adminFails.size > 5000) adminFails.clear();
  return rec;
}

const sameText = (a, b) => {
  const x = crypto.createHash('sha256').update(String(a)).digest();
  const y = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(x, y);
};

router.post('/admin/login', (req, res) => {
  const { email, password } = req.body;
  const adminEmail = (process.env.ADMIN_EMAIL || '').trim();
  const adminPassword = process.env.ADMIN_PASSWORD || '';

  if (!adminEmail || !adminPassword) {
    return res.render('admin_login', { error: 'Admin login is not configured — set ADMIN_EMAIL and ADMIN_PASSWORD in .env.' });
  }

  const ip = req.ip || 'unknown';
  const rec = adminLockState(ip);
  if (rec.lockedUntil > Date.now()) {
    const mins = Math.ceil((rec.lockedUntil - Date.now()) / 60000);
    console.log(`[Admin login] locked attempt ip=${ip}`);
    return res.status(429).render('admin_login', { error: `Too many wrong attempts. Admin login is locked for ${mins} more minute${mins === 1 ? '' : 's'} on this network.` });
  }

  const emailMatches = sameText((email || '').trim().toLowerCase(), adminEmail.toLowerCase());
  const passwordMatches = sameText(password || '', adminPassword);

  if (!emailMatches || !passwordMatches) {
    rec.times.push(Date.now());
    console.log(`[Admin login] failed ip=${ip} email=${String(email || '').slice(0, 80)} (${rec.times.length}/${ADMIN_MAX_FAILS})`);
    if (rec.times.length >= ADMIN_MAX_FAILS) {
      rec.lockedUntil = Date.now() + ADMIN_LOCK_MS;
      rec.times = [];
      console.log(`[Admin login] locked ip=${ip} for 30 minutes`);
      if (process.env.ADMIN_NOTIFY_EMAIL && mailer.isConfigured() && Date.now() - lastLockAlert > 60 * 60 * 1000) {
        lastLockAlert = Date.now();
        mailer
          .sendPlainEmail({
            to: process.env.ADMIN_NOTIFY_EMAIL,
            subject: 'ClassCoach admin login locked after wrong passwords',
            text: [
              `${ADMIN_MAX_FAILS} wrong admin passwords were tried from IP ${ip}, so that network is locked out of the admin login for 30 minutes.`,
              '',
              `Last email tried: ${String(email || '').slice(0, 80) || '(blank)'}`,
              `Time: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}`,
              '',
              'If this was not you, no action is needed. If it keeps happening, consider changing ADMIN_PASSWORD on Railway.'
            ].join('\n')
          })
          .catch((err) => console.error('Admin lock alert failed to send:', err.message));
      }
      return res.status(429).render('admin_login', { error: 'Too many wrong attempts. Admin login is locked for 30 minutes on this network.' });
    }
    return res.render('admin_login', { error: 'Incorrect email or password.' });
  }

  adminFails.delete(ip);
  req.session.isAdminSession = true;
  res.redirect('/admin');
});

router.post('/admin/logout', (req, res) => {
  req.session.isAdminSession = null;
  res.redirect('/admin/login');
});

// --- Dashboard ---

router.get('/admin', requireAdminSession, (req, res) => {
  const q = (req.query.q || '').trim().toLowerCase();
  const f = ['all', 'trial', 'paid', 'expiring', 'expired', 'institute', 'neet', 'inactive'].includes(req.query.f) ? req.query.f : 'all';
  const month = currentMonth();
  const one = (sql, ...p) => db.prepare(sql).get(...p);
  const all = (sql, ...p) => db.prepare(sql).all(...p);

  const instNames = {};
  all('SELECT id, name FROM institutes').forEach((i) => (instNames[i.id] = i.name));
  const referrals = {};
  all('SELECT referred_by_teacher_id AS id, COUNT(*) AS n, SUM(has_purchased) AS bought FROM teachers WHERE referred_by_teacher_id IS NOT NULL GROUP BY referred_by_teacher_id').forEach(
    (r) => (referrals[r.id] = r)
  );

  const allTeachers = all("SELECT * FROM teachers WHERE account_kind != 'campus' ORDER BY created_at DESC").map((t) => {
    const plan = getPlan(t.plan) || {};
    const expiryDays = daysUntil(t.plan_expires_at);
    return {
      ...t,
      batchCount: one('SELECT COUNT(*) AS c FROM batches WHERE teacher_id = ?', t.id).c,
      studentCount: one('SELECT COUNT(*) AS c FROM students JOIN batches ON batches.id = students.batch_id WHERE batches.teacher_id = ?', t.id).c,
      testCount: one('SELECT COUNT(*) AS c FROM tests WHERE teacher_id = ?', t.id).c,
      aiUsed: getUsage(t.id),
      planName: plan.name || t.plan,
      isTrial: isTrialPlan(t.plan),
      instituteName: t.institute_id ? instNames[t.institute_id] || null : null,
      expiryDays,
      active_plan: isPlanActive(t),
      referred: (referrals[t.id] || {}).n || 0,
      referredBought: (referrals[t.id] || {}).bought || 0
    };
  });

  const matchesFilter = (t) => {
    if (f === 'trial') return t.isTrial && t.active_plan;
    if (f === 'paid') return !t.isTrial && t.active_plan;
    if (f === 'expiring') return t.expiryDays !== null && t.expiryDays >= 0 && t.expiryDays <= 7;
    if (f === 'expired') return t.expiryDays !== null && t.expiryDays < 0;
    if (f === 'institute') return !!t.institute_id;
    if (f === 'neet') return t.exam_track === 'neet_jee' && !t.institute_id;
    if (f === 'inactive') return !t.active;
    return true;
  };
  const teachers = allTeachers.filter(
    (t) => matchesFilter(t) && (!q || t.name.toLowerCase().includes(q) || t.email.toLowerCase().includes(q) || (t.phone || '').includes(q) || (t.instituteName || '').toLowerCase().includes(q))
  );

  const daysAgo = (n) => new Date(Date.now() - n * 864e5).toISOString().replace('T', ' ').slice(0, 19);
  const totals = {
    teachers: allTeachers.length,
    activeTeachers: allTeachers.filter((t) => t.active).length,
    newThisWeek: allTeachers.filter((t) => t.created_at >= daysAgo(7)).length,
    newThisMonth: allTeachers.filter((t) => t.created_at >= daysAgo(30)).length,
    onTrial: allTeachers.filter((t) => t.isTrial && t.active_plan).length,
    paid: allTeachers.filter((t) => !t.isTrial && t.active_plan).length,
    expiringSoon: allTeachers.filter((t) => t.expiryDays !== null && t.expiryDays >= 0 && t.expiryDays <= 7).length,
    expired: allTeachers.filter((t) => t.expiryDays !== null && t.expiryDays < 0).length,
    activeLast7: allTeachers.filter((t) => t.last_active_at && t.last_active_at >= new Date(Date.now() - 7 * 864e5).toISOString()).length,
    students: one('SELECT COUNT(*) AS c FROM students').c,
    tests: one('SELECT COUNT(*) AS c FROM tests').c,
    attempts: one('SELECT COUNT(*) AS c FROM attempts').c,
    aiUsedThisMonth: one('SELECT COALESCE(SUM(count), 0) AS c FROM ai_usage WHERE month = ?', month).c
  };

  // Revenue (amounts are stored in paise). WhatsApp payments have order ids starting "wa_".
  const paid = "status = 'paid'";
  const revenue = {
    total: one(`SELECT COALESCE(SUM(amount), 0) AS c FROM payments WHERE ${paid}`).c / 100,
    thisMonth: one(`SELECT COALESCE(SUM(amount), 0) AS c FROM payments WHERE ${paid} AND substr(created_at, 1, 7) = ?`, month).c / 100,
    last30: one(`SELECT COALESCE(SUM(amount), 0) AS c FROM payments WHERE ${paid} AND created_at >= ?`, daysAgo(30)).c / 100,
    count: one(`SELECT COUNT(*) AS c FROM payments WHERE ${paid}`).c,
    viaWhatsApp: one(`SELECT COALESCE(SUM(amount), 0) AS c FROM payments WHERE ${paid} AND substr(razorpay_order_id, 1, 3) = 'wa_'`).c / 100,
    abandoned: one("SELECT COUNT(*) AS c FROM payments WHERE status != 'paid' AND created_at >= ?", daysAgo(30)).c
  };
  const byPlanTrack = { general: 0, neet_jee: 0, institute: 0, career: 0 };
  all(`SELECT plan_id, SUM(amount) AS amt FROM payments WHERE ${paid} GROUP BY plan_id`).forEach((r) => {
    const tr = careerSeats.parseProduct(r.plan_id) ? 'career' : (getPlan(r.plan_id) || {}).track || 'general';
    byPlanTrack[tr] = (byPlanTrack[tr] || 0) + r.amt / 100;
  });
  const payments = all(
    `SELECT p.*, t.name AS teacher_name, t.email AS teacher_email FROM payments p LEFT JOIN teachers t ON t.id = p.teacher_id
     ORDER BY p.created_at DESC LIMIT 25`
  ).map((p) => ({ ...p, planName: (getPlan(p.plan_id) || careerSeats.parseProduct(p.plan_id) || {}).name || p.plan_id, viaWhatsApp: String(p.razorpay_order_id).startsWith('wa_') }));

  const institutes = all('SELECT i.*, t.name AS owner_name, t.email AS owner_email, t.phone AS owner_phone FROM institutes i LEFT JOIN teachers t ON t.id = i.owner_teacher_id ORDER BY i.created_at DESC').map((i) => ({
    ...i,
    planName: (getPlan(i.plan) || {}).name || i.plan,
    isTrial: i.plan === 'inst_trial',
    expiryDays: daysUntil(i.plan_expires_at),
    seatsUsed: teacherSeatsUsed(i.id),
    studentsUsed: one('SELECT COUNT(*) AS c FROM students s JOIN batches b ON b.id = s.batch_id JOIN teachers t ON t.id = b.teacher_id WHERE t.institute_id = ?', i.id).c,
    aiUsed: one('SELECT COALESCE(SUM(u.count), 0) AS c FROM ai_usage u JOIN teachers t ON t.id = u.teacher_id WHERE t.institute_id = ? AND u.month = ?', i.id, month).c
  }));

  const usage = {
    liveGames: one('SELECT COUNT(*) AS c FROM live_sessions').c,
    liveGames30: one('SELECT COUNT(*) AS c FROM live_sessions WHERE created_at >= ?', daysAgo(30)).c,
    livePlayers: one('SELECT COALESCE(SUM(player_count), 0) AS c FROM live_sessions').c,
    videos: one('SELECT COUNT(*) AS c FROM video_lessons').c,
    materials: one('SELECT COUNT(*) AS c FROM materials').c,
    referralSignups: one('SELECT COUNT(*) AS c FROM teachers WHERE referred_by_teacher_id IS NOT NULL').c,
    referralBuyers: one('SELECT COUNT(*) AS c FROM teachers WHERE referred_by_teacher_id IS NOT NULL AND has_purchased = 1').c,
    referralRewards: one('SELECT COALESCE(SUM(referral_rewards_granted), 0) AS c FROM teachers').c,
    blogPublished: one("SELECT COUNT(*) AS c FROM blog_posts WHERE status = 'published'").c,
    blogDrafts: one("SELECT COUNT(*) AS c FROM blog_posts WHERE status != 'published'").c,
    neetTeachers: allTeachers.filter((t) => t.exam_track === 'neet_jee' && !t.institute_id).length
  };

  const planGroups = [
    { label: 'Individual · School & general', plans: Object.values(PLANS).filter((p) => p.track === 'general' || p.id === 'trial') },
    { label: 'Individual · NEET/JEE', plans: Object.values(PLANS).filter((p) => p.track === 'neet_jee') },
    { label: 'Institute', plans: Object.values(PLANS).filter((p) => p.track === 'institute') }
  ];

  res.render('admin_dashboard', {
    teachers,
    totals,
    revenue,
    byPlanTrack,
    career: {
      seatsSold: one('SELECT COALESCE(SUM(qty), 0) AS c FROM career_seats').c,
      seatsLeft: one('SELECT COALESCE(SUM(remaining), 0) AS c FROM career_seats').c,
      tests: one("SELECT COUNT(*) AS c FROM career_attempts WHERE status = 'done'").c,
      locked: one("SELECT COUNT(*) AS c FROM career_attempts WHERE status = 'locked'").c,
      grants: all(
        `SELECT s.*, COALESCE(t.name, i.name) AS owner_name FROM career_seats s LEFT JOIN teachers t ON t.id = s.teacher_id
         LEFT JOIN institutes i ON i.id = s.institute_id ORDER BY s.created_at DESC LIMIT 15`
      ),
      tiers: Object.values(careerSeats.TIERS),
      colleges: require('../lib/career/colleges').collegeList(),
      collegeBatches: all(
        `SELECT b.code, b.title, b.catalog, b.notify_email, b.open, t.name AS teacher_name,
          (SELECT COUNT(*) FROM career_attempts a WHERE a.batch_id = b.id AND a.status != 'in_progress') AS finished
         FROM career_batches b LEFT JOIN teachers t ON t.id = b.teacher_id WHERE b.catalog != '' ORDER BY b.created_at DESC LIMIT 20`
      )
    },
    careerSaved: req.query.careerSaved || null,
    testimonials: all('SELECT * FROM testimonials ORDER BY id DESC'),
    usTutoring: require('./us_tutoring').recentRequests(50),
    usTutoringPayments: require('./us_tutoring').recentPayments(50),
    freeToolStats: require('../lib/freeTools').stats(),
    drip: require('../lib/emailDrip').stats(),
    dripMsg: req.query.dripMsg || null,
    traffic: require('../lib/tracking').report([7, 30, 90].includes(parseInt(req.query.days, 10)) ? parseInt(req.query.days, 10) : 30),
    testimonialSaved: req.query.testimonialSaved || null,
    careerError: req.query.careerError || null,
    payments,
    institutes,
    usage,
    filter: f,
    month,
    plans: Object.values(PLANS),
    planGroups,
    durationLabel,
    q: req.query.q || '',
    saved: req.query.saved || null,
    resetSent: req.query.resetSent || null,
    resetLink: req.query.resetLink || null,
    resetFor: req.query.resetFor || null,
    deleteError: req.query.deleteError || null,
    notifySent: req.query.notifySent || null,
    activated: req.query.activated || null,
    activatedEmailed: req.query.activatedEmailed || '',
    activatedPhone: req.query.activatedPhone || '',
    activatedWa: req.query.activatedWa || '',
    activateError: req.query.activateError || null,
    notifyEmailError: req.query.notifyEmailError || null
  });
});

router.post('/admin/institutes/:id/plan', requireAdminSession, (req, res) => {
  const i = getInstitute(req.params.id);
  if (!i) return res.status(404).send('Not found');
  const chosen = getPlan(req.body.plan_id);
  let expiresAt = i.plan_expires_at;
  if (req.body.extend_months) {
    const months = parseInt(req.body.extend_months, 10) || 0;
    const base = expiresAt && new Date(expiresAt) > new Date() ? expiresAt : new Date();
    expiresAt = addMonths(base, months).toISOString();
  } else if (req.body.clear_expiry === '1') {
    expiresAt = null;
  }
  const planId = chosen && chosen.track === 'institute' ? chosen.id : i.plan;
  setInstitutePlan(i.id, { planId, expiresAt });
  if (planId !== 'inst_trial' && i.owner_teacher_id) markPurchasedAndCheckReferral(i.owner_teacher_id);
  res.redirect('/admin?saved=' + encodeURIComponent(i.name) + '#institutes');
});

// Career test seats for schools that paid offline (bank transfer, cheque,
// WhatsApp). Seats go to the teacher, or to their institute if they're in one.
router.post('/admin/career-seats', requireAdminSession, (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const teacher = db.prepare('SELECT * FROM teachers WHERE lower(email) = ?').get(email);
  const tier = careerSeats.getTier(req.body.tier) ? req.body.tier : null;
  const qty = parseInt(req.body.qty, 10);
  if (!teacher) return res.redirect('/admin?careerError=' + encodeURIComponent(`No teacher with email ${email}`) + '#career');
  if (!tier || !(qty >= 1 && qty <= 5000)) return res.redirect('/admin?careerError=' + encodeURIComponent('Pick a tier and a quantity between 1 and 5000') + '#career');
  careerSeats.addSeats({ teacher, tier, qty, note: String(req.body.note || 'Offline payment').slice(0, 200) });
  res.redirect('/admin?careerSaved=' + encodeURIComponent(`${qty} ${careerSeats.TIERS[tier].name} seats added for ${teacher.name}`) + '#career');
});

// Switches an assessment (by its test code) to a college's own programme list
// (lib/career/colleges.js) and sets who gets the admissions alerts.
router.post('/admin/career-college', requireAdminSession, (req, res) => {
  const { getCollege } = require('../lib/career/colleges');
  const code = String(req.body.code || '').trim().toUpperCase();
  const batch = db.prepare('SELECT * FROM career_batches WHERE code = ?').get(code);
  if (!batch) return res.redirect('/admin?careerError=' + encodeURIComponent(`No assessment with code ${code}`) + '#career');
  const college = getCollege(req.body.catalog);
  const emails = String(req.body.notify_email || '').split(/[,\s;]+/).map((e) => e.trim().toLowerCase()).filter((e) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)).slice(0, 5).join(',');
  db.prepare('UPDATE career_batches SET catalog = ?, level = ?, school = ?, notify_email = ? WHERE id = ?').run(
    college ? college.key : '',
    college ? '12' : batch.level,
    college ? college.name : batch.school,
    emails || batch.notify_email,
    batch.id
  );
  res.redirect('/admin?careerSaved=' + encodeURIComponent(college ? `${code} now uses the ${college.name} programme list (www.classcoach.in/${college.slug})` : `${code} now uses the general career list`) + '#career');
});

// Homepage testimonials. Only add real quotes from teachers who agreed to it.
router.post('/admin/testimonials', requireAdminSession, (req, res) => {
  const name = String(req.body.name || '').trim().slice(0, 80);
  const role = String(req.body.role || '').trim().slice(0, 120);
  const quote = String(req.body.quote || '').trim().slice(0, 400);
  if (!name || !quote) return res.redirect('/admin?testimonialSaved=' + encodeURIComponent('Name and quote are both needed') + '#testimonials');
  db.prepare('INSERT INTO testimonials (name, role, quote) VALUES (?, ?, ?)').run(name, role, quote);
  clearSocialProofCache();
  res.redirect('/admin?testimonialSaved=' + encodeURIComponent(`Added ${name}'s review to the homepage`) + '#testimonials');
});

router.post('/admin/testimonials/:id/toggle', requireAdminSession, (req, res) => {
  db.prepare('UPDATE testimonials SET visible = 1 - visible WHERE id = ?').run(req.params.id);
  clearSocialProofCache();
  res.redirect('/admin#testimonials');
});

router.post('/admin/testimonials/:id/delete', requireAdminSession, (req, res) => {
  db.prepare('DELETE FROM testimonials WHERE id = ?').run(req.params.id);
  clearSocialProofCache();
  res.redirect('/admin#testimonials');
});

// Email follow-up sequence (lib/emailDrip.js).
router.post('/admin/drip/toggle', requireAdminSession, (req, res) => {
  const drip = require('../lib/emailDrip');
  drip.setEnabled(req.body.on === '1');
  res.redirect('/admin?dripMsg=' + encodeURIComponent(req.body.on === '1' ? 'Email follow-ups started. Sending 9am–7pm IST, in small batches.' : 'Email follow-ups paused.') + '#drip');
});

router.post('/admin/drip/test', requireAdminSession, async (req, res) => {
  const to = String(req.body.to || process.env.ADMIN_NOTIFY_EMAIL || 'alimail791@gmail.com').trim();
  try {
    await require('../lib/emailDrip').sendTest(to);
    res.redirect('/admin?dripMsg=' + encodeURIComponent(`Sent all 3 test emails to ${to}. Check inbox and spam.`) + '#drip');
  } catch (err) {
    res.redirect('/admin?dripMsg=' + encodeURIComponent(`Test failed: ${err.message}`) + '#drip');
  }
});

router.post('/admin/drip/import', requireAdminSession, (req, res) => {
  const r = require('../lib/emailDrip').importCsv(req.body.csv);
  res.redirect('/admin?dripMsg=' + encodeURIComponent(`Imported ${r.added} new lead(s); ${r.skipped} skipped (duplicates or not an email).`) + '#drip');
});

router.post('/admin/teachers/:id/toggle-active', requireAdminSession, (req, res) => {
  const target = db.prepare('SELECT * FROM teachers WHERE id = ?').get(req.params.id);
  if (!target) return res.status(404).send('Not found');
  db.prepare('UPDATE teachers SET active = ? WHERE id = ?').run(target.active ? 0 : 1, target.id);
  res.redirect('/admin');
});

router.post('/admin/teachers/:id/plan', requireAdminSession, (req, res) => {
  const target = db.prepare('SELECT * FROM teachers WHERE id = ?').get(req.params.id);
  if (!target) return res.status(404).send('Not found');

  const chosen = getPlan(req.body.plan_id);

  // Institute accounts: the plan lives on the institute and applies to every
  // teacher in it, so change it there (the chosen plan must be an institute plan).
  if (target.institute_id) {
    const i = getInstitute(target.institute_id);
    let expiresAt = i.plan_expires_at;
    if (req.body.extend_months) {
      const months = parseInt(req.body.extend_months, 10) || 0;
      const base = expiresAt && new Date(expiresAt) > new Date() ? expiresAt : new Date();
      expiresAt = addMonths(base, months).toISOString();
    } else if (req.body.clear_expiry === '1') {
      expiresAt = null;
    }
    const planId = chosen && chosen.track === 'institute' ? chosen.id : i.plan;
    setInstitutePlan(i.id, { planId, expiresAt });
    if (planId !== 'inst_trial' && i.owner_teacher_id) markPurchasedAndCheckReferral(i.owner_teacher_id);
    return res.redirect('/admin');
  }
  if (chosen && chosen.track === 'institute') return res.redirect('/admin');

  const maxStudents = chosen ? chosen.max_students : target.max_students;
  const aiLimit = chosen ? chosen.ai_limit_monthly : target.ai_limit_monthly;
  const planId = chosen ? chosen.id : target.plan;

  let expiresAt = target.plan_expires_at;
  if (req.body.extend_months) {
    const months = parseInt(req.body.extend_months, 10) || 0;
    const base = expiresAt && new Date(expiresAt) > new Date() ? expiresAt : new Date();
    expiresAt = addMonths(base, months).toISOString();
  } else if (req.body.clear_expiry === '1') {
    expiresAt = null;
  }

  db.prepare('UPDATE teachers SET plan = ?, max_students = ?, ai_limit_monthly = ?, plan_expires_at = ? WHERE id = ?').run(
    planId,
    maxStudents,
    aiLimit,
    expiresAt,
    target.id
  );

  // First time this teacher goes onto a paid plan, mark it and check
  // whether whoever referred them has now earned a referral reward.
  if (planId !== 'trial') {
    markPurchasedAndCheckReferral(target.id);
  }

  res.redirect('/admin?saved=' + encodeURIComponent(target.name));
});

router.get('/admin/export', requireAdminSession, (req, res) => {
  const tableNames = [
    'teachers',
    'batches',
    'students',
    'tests',
    'questions',
    'attempts',
    'answers',
    'materials',
    'attendance_sessions',
    'attendance_records',
    'homework',
    'homework_completion',
    'report_tokens',
    'ai_usage',
    'payments',
    'institutes',
    'video_lessons',
    'live_sessions',
    'live_players',
    'notifications',
    'practice_recommendations',
    'blog_posts',
    'email_leads'
  ];
  const dump = { exported_at: new Date().toISOString() };
  tableNames.forEach((t) => {
    try {
      dump[t] = db.prepare(`SELECT * FROM ${t}`).all();
    } catch (e) {
      dump[t] = [];
    }
  });
  // Never export password hashes in a backup file that might be shared.
  dump.teachers = dump.teachers.map(({ password_hash, session_token, email_otp, password_reset_token, email_verify_token, ...rest }) => rest);

  res.set('Content-Type', 'application/json');
  res.set('Content-Disposition', `attachment; filename="classcoach_backup_${new Date().toISOString().slice(0, 10)}.json"`);
  res.send(JSON.stringify(dump, null, 2));
});

router.post('/admin/teachers/:id/notify', requireAdminSession, async (req, res) => {
  const target = db.prepare('SELECT * FROM teachers WHERE id = ?').get(req.params.id);
  if (!target) return res.status(404).send('Not found');
  const message = (req.body.message || '').trim();
  if (!message) return res.redirect('/admin');

  notify('teacher', target.id, message, 'ClassCoach Admin');

  if (req.body.also_email && mailer.isConfigured()) {
    try {
      await mailer.sendPlainEmail({ to: target.email, subject: 'A message from ClassCoach', text: message });
      return res.redirect(`/admin?notifySent=${encodeURIComponent(target.name)}`);
    } catch (err) {
      return res.redirect(`/admin?notifyEmailError=${encodeURIComponent(err.message)}`);
    }
  }
  res.redirect(`/admin?notifySent=${encodeURIComponent(target.name)}`);
});

router.post('/admin/teachers/:id/reset-password', requireAdminSession, async (req, res) => {
  const target = db.prepare('SELECT * FROM teachers WHERE id = ?').get(req.params.id);
  if (!target) return res.status(404).send('Not found');

  const token = crypto.randomBytes(20).toString('hex');
  const expires = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  db.prepare('UPDATE teachers SET password_reset_token = ?, password_reset_expires = ? WHERE id = ?').run(
    token,
    expires,
    target.id
  );
  const resetUrl = `${req.protocol}://${req.get('host')}/reset-password/${token}`;

  if (mailer.isConfigured()) {
    try {
      await mailer.sendPasswordResetEmail({ to: target.email, name: target.name, resetUrl });
      return res.redirect(`/admin?resetSent=${encodeURIComponent(target.email)}`);
    } catch (err) {
      return res.redirect(`/admin?resetLink=${encodeURIComponent(resetUrl)}&resetFor=${encodeURIComponent(target.name)}`);
    }
  }
  res.redirect(`/admin?resetLink=${encodeURIComponent(resetUrl)}&resetFor=${encodeURIComponent(target.name)}`);
});

// "Activate" on an incomplete signup: someone filled the form but never
// entered the OTP, so their unverified account was cleaned up. This creates
// (or finishes) their account with the normal free trial and sends them a
// link to set a password and log in — no OTP needed. The admin also gets a
// ready WhatsApp message with the same link.
router.post('/admin/signups/:id/activate', requireAdminSession, async (req, res) => {
  const bcrypt = require('bcryptjs');
  const { trialExpiryFromNow } = require('../lib/plans');
  const tracking = require('../lib/tracking');
  const back = (params) => res.redirect('/admin?' + new URLSearchParams(params).toString() + '#signups');

  const a = db.prepare('SELECT * FROM signup_attempts WHERE id = ?').get(req.params.id);
  if (!a) return res.status(404).send('Not found');
  const email = String(a.email || '').toLowerCase().trim();
  if (!mailer.looksLikeEmail(email)) return back({ activateError: `No valid email for ${a.name || 'this signup'} — can't create an account.` });
  const name = String(a.name || '').trim() || email.split('@')[0];

  let teacher = db.prepare('SELECT * FROM teachers WHERE lower(email) = ?').get(email);
  if (teacher) {
    if (!teacher.signup_verified) db.prepare('UPDATE teachers SET signup_verified = 1, email_otp = NULL, email_otp_expires = NULL WHERE id = ?').run(teacher.id);
  } else {
    const trial = PLANS.trial;
    let referralCode;
    for (let i = 0; i < 5 && !referralCode; i++) {
      const c = `${name.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 10) || 'teacher'}${crypto.randomInt(1000, 9999)}`;
      if (!db.prepare('SELECT id FROM teachers WHERE referral_code = ?').get(c)) referralCode = c;
    }
    const info = db
      .prepare(
        `INSERT INTO teachers
         (name, email, phone, password_hash, plan, max_students, ai_limit_monthly, plan_expires_at, referral_code, signup_verified, signup_source)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
      )
      .run(
        name,
        email,
        String(a.phone || '').trim(),
        bcrypt.hashSync(crypto.randomBytes(24).toString('hex'), 10), // unusable until they set their own
        trial.id,
        trial.max_students,
        trial.ai_limit_monthly,
        trialExpiryFromNow(),
        referralCode,
        String(a.source || 'admin-activated')
      );
    teacher = db.prepare('SELECT * FROM teachers WHERE id = ?').get(info.lastInsertRowid);
  }
  tracking.markVerified(teacher.id, email);

  // Set-password link, valid 7 days (they may not see the message right away).
  const token = crypto.randomBytes(20).toString('hex');
  db.prepare('UPDATE teachers SET password_reset_token = ?, password_reset_expires = ? WHERE id = ?').run(
    token,
    new Date(Date.now() + 7 * 864e5).toISOString(),
    teacher.id
  );
  const base = (process.env.APP_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
  const link = `${base}/reset-password/${token}`;

  let emailed = false;
  if (mailer.isConfigured()) {
    try {
      await mailer.sendPlainEmail({
        to: email,
        subject: 'Your ClassCoach account is ready',
        text: `Hi ${teacher.name},\n\nYou started signing up on ClassCoach but couldn't finish. We've set up your account with the free trial — no code needed.\n\nTap this link to choose your password and log in (valid for 7 days):\n${link}\n\nAfter that, log in any time at ${base}/login with ${email}.\n\nNeed help? WhatsApp us on +91 94434 24064.\n\n— Akbar, ClassCoach`
      });
      emailed = true;
    } catch (err) {
      console.error('Activation email failed:', err.message);
    }
  }

  const waText = `Hi ${teacher.name}, this is Akbar from ClassCoach. I saw you couldn't finish signing up, so I've set up your account with the free trial. Tap here to choose your password and start: ${link}`;
  back({ activated: teacher.name, activatedEmailed: emailed ? email : '', activatedPhone: teacher.phone || '', activatedWa: waText });
});

router.post('/admin/teachers/:id/verify-email', requireAdminSession, (req, res) => {
  const target = db.prepare('SELECT * FROM teachers WHERE id = ?').get(req.params.id);
  if (!target) return res.status(404).send('Not found');
  db.prepare('UPDATE teachers SET email_verified = 1, email_verify_token = NULL WHERE id = ?').run(target.id);
  res.redirect('/admin');
});

router.post('/admin/teachers/:id/delete', requireAdminSession, (req, res) => {
  const target = db.prepare('SELECT * FROM teachers WHERE id = ?').get(req.params.id);
  if (!target) return res.status(404).send('Not found');
  if (req.body.confirm_name !== target.name) {
    return res.redirect('/admin?deleteError=1');
  }
  if (target.institute_role === 'owner' && db.prepare("SELECT COUNT(*) AS c FROM teachers WHERE institute_id = ? AND institute_role = 'teacher'").get(target.institute_id).c > 0) {
    return res.redirect('/admin?deleteError=owner');
  }
  db.prepare('DELETE FROM teachers WHERE id = ?').run(target.id);
  res.redirect('/admin');
});

module.exports = router;
