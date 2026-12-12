// Career aptitude test (after Class 10 and Class 12).
//
// Teacher / school side (logged in):
//   /career                        hub: seat balance, buy seats, assessments
//   /career/batches/:id            share link + QR, student results
//   /career/batches/:id/summary    printable principal summary
// Student side (no login — shared by code / link / QR):
//   /c/:code                       start form
//   /c/t/:token                    the test
//   /career-report/:token          the student's report (shareable with parents)
// College course-fit (lib/career/colleges.js):
//   /<college slug>                e.g. /inspiria — opens the college's latest
//                                  open assessment; ?embed=1 for the college's
//                                  own website (public/course-finder.js)
//   /<college slug>/demo           sales demo with invented students: try the
//                                  test (scored live, nothing saved), sample
//                                  report, counsellor dashboard, summary
const express = require('express');
const crypto = require('crypto');
const QRCode = require('qrcode');
const db = require('../lib/db');
const { requireTeacher } = require('../lib/auth');
const razorpay = require('../lib/razorpay');
const { publicSections } = require('../lib/career/items');
const { buildResult } = require('../lib/career/scoring');
const { CLASS12_STREAMS, STREAMS, CLUSTERS } = require('../lib/career/catalog');
const { TIERS, MAX_QTY, PILOT_SEATS, getTier, seatBalance, useSeat, addSeats } = require('../lib/career/seats');
const { LANGUAGES, generateAiReport } = require('../lib/career/report');
const { sampleStudent, sampleClass } = require('../lib/career/sample');
const { getCollege, collegeBySlug, collegeList, collegesFor } = require('../lib/career/colleges');
const mailer = require('../lib/mailer');
const { collegeDemo } = require('../lib/career/collegeDemo');

const router = express.Router();

const SITE_ORIGIN = process.env.SITE_ORIGIN || 'https://www.classcoach.in';
const newCode = () => crypto.randomBytes(4).toString('hex').slice(0, 6).toUpperCase();
const newToken = () => crypto.randomBytes(18).toString('base64url');

function counselLink(studentName) {
  const num = String(process.env.CAREER_COUNSEL_WHATSAPP || '').replace(/\D/g, '');
  if (!num) return null;
  const text = `Hi, I'd like to book a career counselling session for ${studentName} after the ClassCoach career test.`;
  return `https://wa.me/${num}?text=${encodeURIComponent(text)}`;
}
const counselPartner = () => process.env.CAREER_COUNSEL_NAME || 'our counsellors';

// Batches this teacher may see: their own, or (institute admin) any teacher's in the institute.
function getBatchFor(teacher, id) {
  const b = db.prepare('SELECT * FROM career_batches WHERE id = ?').get(id);
  if (!b) return null;
  if (b.teacher_id === teacher.id) return b;
  if (teacher.institute_id && teacher.institute_role === 'owner') {
    const t = db.prepare('SELECT institute_id FROM teachers WHERE id = ?').get(b.teacher_id);
    if (t && t.institute_id === teacher.institute_id) return b;
  }
  return null;
}

function conductorName(batch) {
  const t = db.prepare('SELECT name, institute_id FROM teachers WHERE id = ?').get(batch.teacher_id);
  if (!t) return '';
  if (t.institute_id) {
    const i = db.prepare('SELECT name FROM institutes WHERE id = ?').get(t.institute_id);
    if (i) return i.name;
  }
  return t.name;
}

const collegeOf = (batch) => (batch ? getCollege(batch.catalog) : null);

function optionName(batch, key) {
  const college = collegeOf(batch);
  const list = college ? college.programmes : batch.level === '10' ? STREAMS : CLUSTERS;
  const o = list.find((x) => x.key === key);
  return o ? o.name : key || '';
}

// ---------------------------------------------------------------- teacher

router.get('/career', requireTeacher, (req, res) => {
  const t = req.teacher;
  // Free pilot seats, once per individual teacher or institute admin
  // (institute teachers share their admin's seats).
  let pilot = false;
  if (!t.career_pilot_given && !(t.institute_id && t.institute_role !== 'owner')) {
    const given = db.prepare('UPDATE teachers SET career_pilot_given = 1 WHERE id = ? AND career_pilot_given = 0').run(t.id).changes;
    if (given) {
      addSeats({ teacher: t, tier: PILOT_SEATS.tier, qty: PILOT_SEATS.qty, note: 'Free pilot' });
      pilot = true;
    }
  }
  const where = t.institute_id && t.institute_role === 'owner'
    ? 'teacher_id IN (SELECT id FROM teachers WHERE institute_id = ?)'
    : 'teacher_id = ?';
  const batches = db
    .prepare(
      `SELECT b.*,
        (SELECT COUNT(*) FROM career_attempts a WHERE a.batch_id = b.id AND a.status = 'done') AS done,
        (SELECT COUNT(*) FROM career_attempts a WHERE a.batch_id = b.id AND a.status = 'locked') AS locked,
        (SELECT COUNT(*) FROM career_attempts a WHERE a.batch_id = b.id AND a.status = 'in_progress') AS started
       FROM career_batches b WHERE ${where} ORDER BY b.created_at DESC`
    )
    .all(t.institute_id && t.institute_role === 'owner' ? t.institute_id : t.id);
  res.render('career_hub', {
    teacher: t,
    batches,
    seats: seatBalance(t),
    tiers: Object.values(TIERS),
    maxQty: MAX_QTY,
    languages: LANGUAGES,
    canBuy: !(t.institute_id && t.institute_role !== 'owner'),
    razorpayConfigured: razorpay.isConfigured(),
    bought: req.query.bought || null,
    pilot,
    colleges: collegesFor(t),
    error: req.query.error || null
  });
});

router.post('/career/batches', requireTeacher, (req, res) => {
  const title = String(req.body.title || '').trim().slice(0, 120);
  if (!title) return res.redirect('/career?error=' + encodeURIComponent('Give the assessment a name, e.g. "Class 10 A — 2026".'));
  const college = collegesFor(req.teacher).find((c) => c.key === req.body.catalog) || null;
  const level = college || req.body.level === '12' ? '12' : '10';
  const tier = getTier(req.body.tier) ? req.body.tier : 'standard';
  const language = LANGUAGES.includes(req.body.language) ? req.body.language : 'English';
  const school = String(req.body.school || '').trim().slice(0, 160) || (college ? college.name : '');
  let code = newCode();
  while (db.prepare('SELECT 1 FROM career_batches WHERE code = ?').get(code)) code = newCode();
  const id = db
    .prepare('INSERT INTO career_batches (teacher_id, title, school, level, tier, language, code, catalog) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(req.teacher.id, title, school, level, tier, language, code, college ? college.key : '').lastInsertRowid;
  res.redirect(`/career/batches/${id}`);
});

router.get('/career/batches/:id', requireTeacher, async (req, res) => {
  const batch = getBatchFor(req.teacher, req.params.id);
  if (!batch) return res.status(404).send('Not found');
  const attempts = db.prepare('SELECT * FROM career_attempts WHERE batch_id = ? ORDER BY submitted_at DESC, started_at DESC').all(batch.id);
  const college = collegeOf(batch);
  const link = college ? `${SITE_ORIGIN}/${college.slug}` : `${SITE_ORIGIN}/c/${batch.code}`;
  const qr = await QRCode.toDataURL(link, { margin: 1, width: 220 });
  res.render('career_batch', {
    teacher: req.teacher,
    batch,
    college,
    siteOrigin: SITE_ORIGIN,
    leadStatuses: LEAD_STATUSES,
    saved: req.query.saved || null,
    attempts: attempts.map((a) => ({ ...a, topName: optionName(batch, a.top_key), result: a.result_json ? JSON.parse(a.result_json) : null })),
    summary: batchSummary(batch, attempts),
    link,
    qr,
    tier: TIERS[batch.tier],
    seats: seatBalance(req.teacher),
    unlocked: req.query.unlocked || null,
    error: req.query.error || null
  });
});

// Admission follow-up for college assessments.
const LEAD_STATUSES = { new: 'New', contacted: 'Contacted', counselled: 'Counselled', applied: 'Applied', admitted: 'Admitted', not_interested: 'Not interested' };

router.post('/career/attempts/:id/lead', requireTeacher, (req, res) => {
  const a = db.prepare('SELECT * FROM career_attempts WHERE id = ?').get(req.params.id);
  const batch = a && getBatchFor(req.teacher, a.batch_id);
  if (!batch) return res.status(404).send('Not found');
  const status = LEAD_STATUSES[req.body.lead_status] ? req.body.lead_status : a.lead_status;
  const note = req.body.lead_note === undefined ? a.lead_note : String(req.body.lead_note).trim().slice(0, 300);
  db.prepare('UPDATE career_attempts SET lead_status = ?, lead_note = ? WHERE id = ?').run(status, note, a.id);
  res.redirect(`/career/batches/${batch.id}?saved=1#s${a.id}`);
});

router.post('/career/batches/:id/notify', requireTeacher, (req, res) => {
  const batch = getBatchFor(req.teacher, req.params.id);
  if (!batch) return res.status(404).send('Not found');
  const emails = String(req.body.notify_email || '')
    .split(/[,\s;]+/)
    .map((e) => e.trim().toLowerCase())
    .filter((e) => mailer.looksLikeEmail(e))
    .slice(0, 5);
  db.prepare('UPDATE career_batches SET notify_email = ? WHERE id = ?').run(emails.join(','), batch.id);
  res.redirect(`/career/batches/${batch.id}?saved=1`);
});

function batchSummary(batch, attempts) {
  const done = attempts.filter((a) => a.status === 'done');
  const counts = {};
  done.forEach((a) => (counts[a.top_key] = (counts[a.top_key] || 0) + 1));
  const split = Object.entries(counts)
    .map(([key, n]) => ({ key, name: optionName(batch, key), n, pct: Math.round((n / done.length) * 100) }))
    .sort((a, b) => b.n - a.n);
  const counselling = done.filter((a) => a.needs_counselling);
  return { total: done.length, split, counselling: counselling.length };
}

router.post('/career/batches/:id/toggle', requireTeacher, (req, res) => {
  const batch = getBatchFor(req.teacher, req.params.id);
  if (!batch) return res.status(404).send('Not found');
  db.prepare('UPDATE career_batches SET open = ? WHERE id = ?').run(batch.open ? 0 : 1, batch.id);
  res.redirect(`/career/batches/${batch.id}`);
});

// Uses seats for tests that were submitted while no seat was free.
router.post('/career/batches/:id/unlock', requireTeacher, (req, res) => {
  const batch = getBatchFor(req.teacher, req.params.id);
  if (!batch) return res.status(404).send('Not found');
  const owner = db.prepare('SELECT * FROM teachers WHERE id = ?').get(batch.teacher_id);
  const locked = db.prepare("SELECT id FROM career_attempts WHERE batch_id = ? AND status = 'locked' ORDER BY submitted_at").all(batch.id);
  let n = 0;
  const unlocked = [];
  const run = db.transaction(() => {
    for (const a of locked) {
      if (!useSeat(owner, batch.tier)) break;
      db.prepare("UPDATE career_attempts SET status = 'done' WHERE id = ?").run(a.id);
      unlocked.push(a.id);
      n++;
    }
  });
  run();
  if (TIERS[batch.tier].ai) unlocked.forEach((id) => generateAiReport(id));
  if (!n) return res.redirect(`/career/batches/${batch.id}?error=` + encodeURIComponent(`No ${TIERS[batch.tier].name} seats left. Buy seats on the Career Test page first.`));
  res.redirect(`/career/batches/${batch.id}?unlocked=${n}`);
});

router.post('/career/attempts/:id/retry-ai', requireTeacher, (req, res) => {
  const a = db.prepare('SELECT * FROM career_attempts WHERE id = ?').get(req.params.id);
  const batch = a && getBatchFor(req.teacher, a.batch_id);
  if (!batch) return res.status(404).send('Not found');
  if (a.status === 'done' && TIERS[batch.tier].ai) generateAiReport(a.id);
  res.redirect(`/career/batches/${batch.id}`);
});

// Everything the principal summary page needs, from rows that carry a parsed `result`.
function summaryView(batch, rows) {
  const avg = (pick) => {
    if (!rows.length) return [];
    const first = pick(rows[0].result);
    return first.map((x, i) => ({ label: x.label, pct: Math.round(rows.reduce((s, r) => s + pick(r.result)[i].pct, 0) / rows.length) }));
  };
  return {
    batch,
    rows,
    summary: batchSummary(batch, rows),
    aptitudeAvg: avg((r) => r.aptitude),
    interestAvg: avg((r) => r.interests.slice().sort((a, b) => a.key.localeCompare(b.key))),
    optionName: (k) => optionName(batch, k)
  };
}

router.get('/career/batches/:id/summary', requireTeacher, (req, res) => {
  const batch = getBatchFor(req.teacher, req.params.id);
  if (!batch) return res.status(404).send('Not found');
  const attempts = db.prepare("SELECT * FROM career_attempts WHERE batch_id = ? AND status = 'done' ORDER BY section, roll_no, student_name").all(batch.id);
  const rows = attempts.map((a) => ({ ...a, result: JSON.parse(a.result_json) }));
  res.render('career_summary', { ...summaryView(batch, rows), conductor: conductorName(batch) });
});

// ---------------------------------------------------------------- public samples
// Demo pages for principals and parents (no login, nothing stored).
const SAMPLE_BATCH = { id: 0, title: 'Class 10 A — Sample', school: 'Sample Public School', level: '10', tier: 'standard', code: 'SAMPLE' };

router.get('/sample-career-report', (req, res) => {
  const s = sampleStudent();
  res.render('career_report', {
    attempt: s.attempt,
    batch: SAMPLE_BATCH,
    tier: TIERS.standard,
    conductor: SAMPLE_BATCH.school,
    result: s.result,
    ai: s.ai,
    counselLink: counselLink('my child'),
    counselPartner: counselPartner(),
    reportUrl: `${SITE_ORIGIN}/sample-career-report`,
    sample: true
  });
});

router.get('/sample-class-summary', (req, res) => {
  res.render('career_summary', { ...summaryView(SAMPLE_BATCH, sampleClass()), conductor: SAMPLE_BATCH.school, sample: true });
});

router.get('/career/batches/:id/export.csv', requireTeacher, (req, res) => {
  const batch = getBatchFor(req.teacher, req.params.id);
  if (!batch) return res.status(404).send('Not found');
  const attempts = db.prepare('SELECT * FROM career_attempts WHERE batch_id = ? ORDER BY section, roll_no, student_name').all(batch.id);
  const esc = (v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
  const head = ['Name', 'Section', 'Roll no', 'Class 12 stream', 'Own goal', 'Status', 'Top 1', 'Fit 1', 'Top 2', 'Top 3', 'Interest code', 'Needs counselling', 'Reasons', 'Parent phone', 'Student phone', 'Student email', 'Admission status', 'Counsellor note', 'Report link'];
  const lines = attempts.map((a) => {
    const r = a.result_json ? JSON.parse(a.result_json) : null;
    return [
      a.student_name,
      a.section,
      a.roll_no,
      CLASS12_STREAMS[a.current_stream] || '',
      a.aspiration,
      a.status,
      r && r.top[0] ? r.top[0].name : '',
      r && r.top[0] ? r.top[0].fit : '',
      r && r.top[1] ? r.top[1].name : '',
      r && r.top[2] ? r.top[2].name : '',
      r ? r.interestCode : '',
      a.needs_counselling ? 'Yes' : '',
      r ? r.counselReasons.join('; ') : '',
      a.parent_phone,
      a.student_phone,
      a.student_email,
      LEAD_STATUSES[a.lead_status] || a.lead_status,
      a.lead_note,
      a.status === 'done' ? `${SITE_ORIGIN}/career-report/${a.token}` : ''
    ].map(esc).join(',');
  });
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="career-${batch.code}.csv"`);
  res.send('﻿' + [head.map(esc).join(',')].concat(lines).join('\n'));
});

// ---------------------------------------------------------------- student

// Student pages may sit inside a college's own website (?embed=1).
function frameable(req, res, next) {
  res.removeHeader('X-Frame-Options');
  res.set('Content-Security-Policy', 'frame-ancestors *');
  next();
}
const isEmbed = (req) => req.query.embed === '1';
const withEmbed = (url, embed) => (embed ? `${url}${url.includes('?') ? '&' : '?'}embed=1` : url);

function openBatch(code) {
  return db.prepare('SELECT * FROM career_batches WHERE code = ?').get(String(code || '').toUpperCase());
}

function renderStart(res, req, batch, extra = {}) {
  res.status(extra.status || 200).render('career_start', {
    batch,
    conductor: batch && batch.teacher_id ? conductorName(batch) : (batch && batch.school) || '',
    college: collegeOf(batch),
    streams: CLASS12_STREAMS,
    languages: LANGUAGES,
    embed: isEmbed(req),
    error: null,
    form: {},
    ...extra
  });
}

router.get('/c', frameable, (req, res) => {
  if (req.query.code) return res.redirect(withEmbed(`/c/${encodeURIComponent(String(req.query.code).trim().toUpperCase())}`, isEmbed(req)));
  renderStart(res, req, null);
});

// A college's own page: its latest open assessment (www.classcoach.in/inspiria).
collegeList().forEach((c) => {
  router.get(`/${c.slug}`, frameable, (req, res) => {
    const batch =
      db.prepare('SELECT * FROM career_batches WHERE catalog = ? AND open = 1 ORDER BY created_at DESC LIMIT 1').get(c.key) ||
      db.prepare('SELECT * FROM career_batches WHERE catalog = ? ORDER BY created_at DESC LIMIT 1').get(c.key);
    if (!batch) return res.status(404).send(`The ${c.name} course-fit test is not open yet. Please check again soon.`);
    renderStart(res, req, batch, { error: batch.open ? null : 'This test is closed right now. Please contact the admissions office.' });
  });
});

// ---------------------------------------------------------------- college demo
// A clickable demo for a college before it signs up. Nothing is stored.
collegeList().forEach((c) => {
  const base = `/${c.slug}/demo`;
  const demoBatch = () => collegeDemo(c).batch;
  const demoTeacher = { id: 0, name: `${c.shortName} Admissions`, email: collegeDemo(c).batch.notify_email, plan: 'paid' };

  router.get(base, async (req, res) =>
    res.render('college_demo', { college: c, base, qr: await QRCode.toDataURL(`${SITE_ORIGIN}${base}/start`, { margin: 1, width: 220 }) }));

  // The student's side, scored live.
  router.get(`${base}/start`, frameable, (req, res) => renderStart(res, req, demoBatch(), { demo: true, formAction: `${base}/start` }));
  router.post(`${base}/start`, frameable, (req, res) => {
    const f = {
      student_name: String(req.body.student_name || '').trim().slice(0, 80),
      current_stream: CLASS12_STREAMS[req.body.current_stream] ? req.body.current_stream : '',
      aspiration: String(req.body.aspiration || '').trim().slice(0, 120),
      student_phone: String(req.body.student_phone || '').replace(/[^\d+]/g, '').slice(0, 15),
      section: String(req.body.section || '').trim().slice(0, 40)
    };
    const fail = (error) => renderStart(res, req, demoBatch(), { status: 400, error, form: f, demo: true, formAction: `${base}/start` });
    if (!f.student_name) return fail('Please enter your name.');
    if (!f.current_stream) return fail('Please choose your Class 12 stream.');
    const q = new URLSearchParams({ n: f.student_name, s: f.current_stream, g: f.aspiration, sc: f.section });
    if (isEmbed(req)) q.set('embed', '1');
    res.redirect(`${base}/test?${q}`);
  });
  router.get(`${base}/test`, frameable, (req, res) => {
    const attempt = {
      student_name: String(req.query.n || 'Student').slice(0, 80),
      current_stream: CLASS12_STREAMS[req.query.s] ? req.query.s : '',
      aspiration: String(req.query.g || '').slice(0, 120),
      section: String(req.query.sc || '').slice(0, 40),
      token: 'demo'
    };
    const hidden = { n: attempt.student_name, s: attempt.current_stream, g: attempt.aspiration, sc: attempt.section };
    res.render('career_test', { attempt, batch: demoBatch(), college: c, embed: isEmbed(req), sections: publicSections(), demo: true, formAction: withEmbed(`${base}/test`, isEmbed(req)), hidden });
  });
  router.post(`${base}/test`, frameable, (req, res) => {
    const answers = {};
    Object.entries(req.body || {}).forEach(([k, v]) => {
      if (/^[aip]_[a-zA-Z]+_\d+$/.test(k)) answers[k] = String(v).slice(0, 2);
    });
    const attempt = {
      student_name: String(req.body.n || 'Student').slice(0, 80),
      current_stream: CLASS12_STREAMS[req.body.s] ? req.body.s : '',
      aspiration: String(req.body.g || '').slice(0, 120),
      section: String(req.body.sc || '').slice(0, 40),
      roll_no: '',
      token: 'demo',
      status: 'done',
      ai_status: 'ready',
      submitted_at: new Date().toISOString().slice(0, 19).replace('T', ' ')
    };
    const result = buildResult('12', attempt, answers, c);
    res.render('career_report', {
      attempt, batch: demoBatch(), tier: TIERS.basic, college: c, embed: isEmbed(req), conductor: c.name, result, ai: null,
      counselLink: null, counselPartner: counselPartner(), reportUrl: `${SITE_ORIGIN}${base}`, demo: true, demoBase: base
    });
  });

  // A finished Standard report (with the written explanation).
  router.get([`${base}/report`, `${base}/report/:i`], (req, res) => {
    const d = collegeDemo(c);
    const a = d.attempts[(parseInt(req.params.i, 10) || 1) - 1] || d.attempts[0];
    res.render('career_report', {
      attempt: a, batch: d.batch, tier: TIERS.standard, college: c, embed: false, conductor: c.name, result: a.result, ai: a.ai_json ? JSON.parse(a.ai_json) : null,
      counselLink: null, counselPartner: counselPartner(), reportUrl: `${SITE_ORIGIN}${base}/report`, demo: true, demoBase: base
    });
  });

  // The counsellor's view of all students, read-only.
  router.get(`${base}/dashboard`, async (req, res) => {
    const d = collegeDemo(c);
    const link = `${SITE_ORIGIN}/${c.slug}`;
    res.render('career_batch', {
      teacher: demoTeacher, batch: d.batch, college: c, siteOrigin: SITE_ORIGIN, leadStatuses: LEAD_STATUSES, saved: null,
      attempts: d.attempts.map((a) => ({ ...a, topName: optionName(d.batch, a.top_key) })),
      summary: batchSummary(d.batch, d.attempts), link, qr: await QRCode.toDataURL(link, { margin: 1, width: 220 }),
      tier: TIERS.standard, seats: { basic: 0, standard: 190, premium: 0 }, unlocked: null, error: null, demo: true, demoBase: base
    });
  });

  router.get(`${base}/summary`, (req, res) => {
    const d = collegeDemo(c);
    res.render('career_summary', { ...summaryView(d.batch, d.attempts), conductor: c.name, sample: true, demoBase: base });
  });

  // The test inside a college website (Option 2).
  router.get(`${base}/website`, (req, res) => res.render('college_demo_website', { college: c, base, siteOrigin: SITE_ORIGIN }));
});

router.get('/c/:code', frameable, (req, res) => {
  const batch = openBatch(req.params.code);
  if (!batch) return renderStart(res, req, null, { status: 404, error: 'That test code was not found. Check it with your teacher.' });
  renderStart(res, req, batch, { error: batch.open ? null : 'This test is closed. Ask your teacher to open it.' });
});

router.post('/c/:code', frameable, (req, res) => {
  const batch = openBatch(req.params.code);
  if (!batch) return res.status(404).send('Not found');
  const college = collegeOf(batch);
  const f = {
    student_name: String(req.body.student_name || '').trim().slice(0, 80),
    section: String(req.body.section || '').trim().slice(0, 40),
    roll_no: String(req.body.roll_no || '').trim().slice(0, 20),
    current_stream: CLASS12_STREAMS[req.body.current_stream] ? req.body.current_stream : '',
    aspiration: String(req.body.aspiration || '').trim().slice(0, 120),
    parent_phone: String(req.body.parent_phone || '').replace(/[^\d+]/g, '').slice(0, 15),
    student_phone: String(req.body.student_phone || '').replace(/[^\d+]/g, '').slice(0, 15),
    student_email: String(req.body.student_email || '').trim().toLowerCase().slice(0, 120),
    language: LANGUAGES.includes(req.body.language) ? req.body.language : batch.language
  };
  const fail = (error) => renderStart(res, req, batch, { status: 400, error, form: f });
  if (!batch.open) return fail('This test is closed. Ask your teacher to open it.');
  if (!f.student_name) return fail('Please enter your name.');
  if ((batch.level === '12' || college) && !f.current_stream) return fail('Please choose your Class 12 stream.');
  if (college && f.student_phone.replace(/\D/g, '').length < 10) return fail('Please enter your 10-digit mobile number.');
  if (f.student_email && !mailer.looksLikeEmail(f.student_email)) return fail('Please check your email address.');

  const token = newToken();
  db.prepare(
    'INSERT INTO career_attempts (batch_id, token, student_name, section, roll_no, current_stream, aspiration, parent_phone, student_phone, student_email, language) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(batch.id, token, f.student_name, f.section, f.roll_no, f.current_stream, f.aspiration, f.parent_phone, f.student_phone, f.student_email, f.language);
  res.redirect(withEmbed(`/c/t/${token}`, isEmbed(req)));
});

function attemptByToken(token) {
  const a = db.prepare('SELECT * FROM career_attempts WHERE token = ?').get(String(token || ''));
  if (!a) return null;
  a.batch = db.prepare('SELECT * FROM career_batches WHERE id = ?').get(a.batch_id);
  return a;
}

router.get('/c/t/:token', frameable, (req, res) => {
  const a = attemptByToken(req.params.token);
  if (!a) return res.status(404).send('This test link is not valid.');
  if (a.status !== 'in_progress') return res.redirect(withEmbed(`/career-report/${a.token}`, isEmbed(req)));
  res.render('career_test', { attempt: a, batch: a.batch, college: collegeOf(a.batch), embed: isEmbed(req), sections: publicSections() });
});

// Emails the college's admissions team when a student finishes its test.
async function notifyAdmissions(attemptId) {
  try {
    const a = attemptByToken((db.prepare('SELECT token FROM career_attempts WHERE id = ?').get(attemptId) || {}).token);
    if (!a || !a.batch.notify_email || !mailer.isConfigured()) return;
    const college = collegeOf(a.batch);
    const r = JSON.parse(a.result_json || 'null');
    const top = r && r.top.length ? r.top.map((t, i) => `${i + 1}. ${t.name} (${t.fit}/100)`).join('\n') : '(report locked — add seats)';
    const text = [
      `${a.student_name} has finished the ${college ? college.name + ' course-fit' : 'career'} test.`,
      '',
      `Mobile: ${a.student_phone || '—'}`,
      `Email: ${a.student_email || '—'}`,
      `Parent WhatsApp: ${a.parent_phone || '—'}`,
      `Class 12 stream: ${CLASS12_STREAMS[a.current_stream] || '—'}`,
      `Own goal: ${a.aspiration || '—'}`,
      '',
      'Top matching programmes:',
      top,
      r && r.counselReasons.length ? `\nFor the counsellor: ${r.counselReasons.join('; ')}` : '',
      '',
      `Report: ${SITE_ORIGIN}/career-report/${a.token}`,
      `All students: ${SITE_ORIGIN}/career/batches/${a.batch.id}`
    ].join('\n');
    const subject = `New ${college ? college.shortName + ' ' : ''}course-fit test: ${a.student_name}${r && r.top[0] ? ' — ' + r.top[0].name : ''}`;
    for (const to of a.batch.notify_email.split(',').filter(Boolean)) {
      await mailer.sendPlainEmail({ to, subject, text });
    }
  } catch (err) {
    console.error(`Career admissions alert ${attemptId} failed:`, err.message);
  }
}

router.post('/c/t/:token', frameable, (req, res) => {
  const a = attemptByToken(req.params.token);
  if (!a) return res.status(404).send('This test link is not valid.');
  if (a.status !== 'in_progress') return res.redirect(withEmbed(`/career-report/${a.token}`, isEmbed(req)));

  const answers = {};
  Object.entries(req.body || {}).forEach(([k, v]) => {
    if (/^[aip]_[a-zA-Z]+_\d+$/.test(k)) answers[k] = String(v).slice(0, 2);
  });
  const result = buildResult(a.batch.level, a, answers, collegeOf(a.batch));
  const owner = db.prepare('SELECT * FROM teachers WHERE id = ?').get(a.batch.teacher_id);

  let status = 'locked';
  db.transaction(() => {
    if (owner && useSeat(owner, a.batch.tier)) status = 'done';
    db.prepare(
      "UPDATE career_attempts SET status = ?, answers_json = ?, result_json = ?, top_key = ?, needs_counselling = ?, submitted_at = datetime('now') WHERE id = ?"
    ).run(status, JSON.stringify(answers), JSON.stringify(result), result.top[0] ? result.top[0].key : null, result.needsCounselling ? 1 : 0, a.id);
  })();

  if (status === 'done' && TIERS[a.batch.tier].ai) generateAiReport(a.id);
  notifyAdmissions(a.id);
  res.redirect(withEmbed(`/career-report/${a.token}`, isEmbed(req)));
});

router.get('/career-report/:token', frameable, (req, res) => {
  const a = attemptByToken(req.params.token);
  if (!a) return res.status(404).send('This report link is not valid.');
  if (a.status === 'in_progress') return res.redirect(withEmbed(`/c/t/${a.token}`, isEmbed(req)));
  const tier = TIERS[a.batch.tier];
  const college = collegeOf(a.batch);
  res.render('career_report', {
    attempt: a,
    batch: a.batch,
    tier,
    college,
    embed: isEmbed(req),
    conductor: conductorName(a.batch),
    result: a.result_json ? JSON.parse(a.result_json) : null,
    ai: a.ai_json ? JSON.parse(a.ai_json) : null,
    // A college's students talk to the college's own admissions team.
    counselLink: college ? null : counselLink(a.student_name),
    counselPartner: counselPartner(),
    reportUrl: `${SITE_ORIGIN}/career-report/${a.token}`
  });
});

module.exports = router;
