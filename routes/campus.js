// CampusOne — campus career readiness (AI Smart Campus MVP).
//
// Placement officer / teacher side (logged in):
//   /campus                         hub: cohorts, start a new one
//   /campus/cohorts/:id             share link + QR, target jobs, students and readiness
//   /campus/cohorts/:id/export.csv  students as a spreadsheet
//   /campus/jobs/:id                edit a target job's skills
// Student side (no login — shared by code / link / QR):
//   /cx/:code                       join form
//   /cx/s/:token                    skill board, target job, JD match, gap plan
//   /cx/s/:token/resume             ATS-friendly resume builder (+ /print)
const express = require('express');
const crypto = require('crypto');
const QRCode = require('qrcode');
const db = require('../lib/db');
const { requireTeacher } = require('../lib/auth');
const { checkAiLimit, recordAiUsage } = require('../lib/usage');
const { creditsFor } = require('../lib/credits');
const { getDomain, domainList, LEVELS, JOB_READY_LEVEL } = require('../lib/campus/domains');
const { extractSkills, extractSkillsAI, jobMatch, band, rankJobs, suggestTarget, resumeCheck } = require('../lib/campus/match');

const router = express.Router();

const SITE_ORIGIN = process.env.SITE_ORIGIN || 'https://www.classcoach.in';
const newCode = () => crypto.randomBytes(4).toString('hex').slice(0, 6).toUpperCase();
const newToken = () => crypto.randomBytes(18).toString('base64url');
const clip = (v, n) => String(v || '').trim().slice(0, n);
const parse = (s, fallback) => {
  try {
    return JSON.parse(s);
  } catch (e) {
    return fallback;
  }
};
const back = (path, msg, key = 'error') => `${path}?${key}=${encodeURIComponent(msg)}`;

// Cohorts this teacher may see: their own, or (institute admin) any teacher's in the institute.
function getCohortFor(teacher, id) {
  const c = db.prepare('SELECT * FROM campus_cohorts WHERE id = ?').get(id);
  if (!c) return null;
  if (c.teacher_id === teacher.id) return c;
  if (teacher.institute_id && teacher.institute_role === 'owner') {
    const t = db.prepare('SELECT institute_id FROM teachers WHERE id = ?').get(c.teacher_id);
    if (t && t.institute_id === teacher.institute_id) return c;
  }
  return null;
}

const jobsOf = (cohortId) =>
  db.prepare('SELECT * FROM campus_jobs WHERE cohort_id = ? ORDER BY created_at, id').all(cohortId).map((j) => ({ ...j, skills: parse(j.skills_json, []) }));

// One student's numbers: target job, match against it, readiness band.
function studentView(cohort, s, jobs) {
  const skills = parse(s.skills_json, {});
  const target = jobs.find((j) => j.id === s.target_job_id) || null;
  const match = target ? jobMatch(cohort.domain, skills, target.skills) : null;
  const score = match ? match.pct : 0;
  return { ...s, skills, resume: parse(s.resume_json, {}), rated: Object.keys(skills).length > 0, target, match, score, band: band(score, cohort.ready_threshold) };
}

const waNumber = (phone) => {
  const d = String(phone || '').replace(/\D/g, '');
  if (d.length === 10) return '91' + d;
  return d.length >= 11 ? d : '';
};

// ---------------------------------------------------------------- staff

router.get('/campus', requireTeacher, (req, res) => {
  const t = req.teacher;
  const owner = t.institute_id && t.institute_role === 'owner';
  const cohorts = db
    .prepare(
      `SELECT c.*,
        (SELECT COUNT(*) FROM campus_students s WHERE s.cohort_id = c.id) AS students,
        (SELECT COUNT(*) FROM campus_jobs j WHERE j.cohort_id = c.id) AS jobs
       FROM campus_cohorts c WHERE ${owner ? 'c.teacher_id IN (SELECT id FROM teachers WHERE institute_id = ?)' : 'c.teacher_id = ?'}
       ORDER BY c.created_at DESC`
    )
    .all(owner ? t.institute_id : t.id);
  res.render('campus_hub', {
    teacher: t,
    cohorts: cohorts.map((c) => ({ ...c, domainName: getDomain(c.domain).name })),
    domains: domainList(),
    error: req.query.error || null
  });
});

router.post('/campus/cohorts', requireTeacher, (req, res) => {
  const title = clip(req.body.title, 120);
  if (!title) return res.redirect(back('/campus', 'Give the group a name, e.g. "B.Com final year 2026–27".'));
  const domain = getDomain(req.body.domain).key;
  const threshold = Math.min(100, Math.max(50, parseInt(req.body.ready_threshold, 10) || 80));
  let code = newCode();
  while (db.prepare('SELECT 1 FROM campus_cohorts WHERE code = ?').get(code)) code = newCode();
  const id = db
    .prepare('INSERT INTO campus_cohorts (teacher_id, title, college, domain, ready_threshold, code) VALUES (?, ?, ?, ?, ?, ?)')
    .run(req.teacher.id, title, clip(req.body.college, 160), domain, threshold, code).lastInsertRowid;
  if (req.body.templates) addTemplates(id, domain);
  res.redirect(`/campus/cohorts/${id}`);
});

function addTemplates(cohortId, domainKey) {
  const have = new Set(jobsOf(cohortId).filter((j) => j.source === 'template').map((j) => j.role));
  const ins = db.prepare("INSERT INTO campus_jobs (cohort_id, role, skills_json, source) VALUES (?, ?, ?, 'template')");
  let n = 0;
  getDomain(domainKey).roles.forEach((r) => {
    if (have.has(r.role)) return;
    ins.run(cohortId, r.role, JSON.stringify(r.skills));
    n++;
  });
  return n;
}

router.get('/campus/cohorts/:id', requireTeacher, async (req, res) => {
  const cohort = getCohortFor(req.teacher, req.params.id);
  if (!cohort) return res.status(404).send('Not found');
  const jobs = jobsOf(cohort.id);
  const students = db
    .prepare('SELECT * FROM campus_students WHERE cohort_id = ?')
    .all(cohort.id)
    .map((s) => studentView(cohort, s, jobs))
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  const counts = { ready: 0, close: 0, risk: 0 };
  students.forEach((s) => counts[s.band.key]++);
  const withTarget = students.filter((s) => s.target);
  const avg = withTarget.length ? Math.round(withTarget.reduce((n, s) => n + s.score, 0) / withTarget.length) : 0;
  // Batch-wide gaps: how many students are below job-ready on each skill of their target.
  const gapCount = {};
  withTarget.forEach((s) => s.match.gaps.forEach((g) => (gapCount[g.name] = (gapCount[g.name] || 0) + 1)));
  const topGaps = Object.entries(gapCount).map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n).slice(0, 5);
  const link = `${SITE_ORIGIN}/cx/${cohort.code}`;
  const domain = getDomain(cohort.domain);
  res.render('campus_cohort', {
    teacher: req.teacher,
    cohort,
    domain,
    jobs: jobs.map((j) => ({ ...j, skillNames: j.skills.filter((k) => domain.skills[k]).map((k) => domain.skills[k].name), students: students.filter((s) => s.target_job_id === j.id).length })),
    students,
    counts,
    avg,
    topGaps,
    link,
    qr: await QRCode.toDataURL(link, { margin: 1, width: 200 }),
    filter: ['ready', 'close', 'risk'].includes(req.query.band) ? req.query.band : '',
    ok: req.query.ok || null,
    error: req.query.error || null
  });
});

router.post('/campus/cohorts/:id/toggle', requireTeacher, (req, res) => {
  const cohort = getCohortFor(req.teacher, req.params.id);
  if (!cohort) return res.status(404).send('Not found');
  db.prepare('UPDATE campus_cohorts SET open = ? WHERE id = ?').run(cohort.open ? 0 : 1, cohort.id);
  res.redirect(`/campus/cohorts/${cohort.id}`);
});

router.post('/campus/cohorts/:id/templates', requireTeacher, (req, res) => {
  const cohort = getCohortFor(req.teacher, req.params.id);
  if (!cohort) return res.status(404).send('Not found');
  const n = addTemplates(cohort.id, cohort.domain);
  res.redirect(back(`/campus/cohorts/${cohort.id}`, n ? `Added ${n} role template${n === 1 ? '' : 's'}.` : 'All role templates are already added.', 'ok'));
});

// Add a target job from a real job description. Skills come from keyword
// matching (free) or, if ticked, AI (1 credit from the teacher's allowance).
router.post('/campus/cohorts/:id/jobs', requireTeacher, async (req, res) => {
  const cohort = getCohortFor(req.teacher, req.params.id);
  if (!cohort) return res.status(404).send('Not found');
  const here = `/campus/cohorts/${cohort.id}`;
  const role = clip(req.body.role, 120);
  const jd = clip(req.body.jd_text, 12000);
  if (!role) return res.redirect(back(here, 'Enter the job title.') + '#add-job');
  if (jd.length < 40) return res.redirect(back(here, 'Paste the job description (at least a few lines) so its skills can be found.') + '#add-job');
  let skills = extractSkills(cohort.domain, jd);
  let source = 'jd';
  let aiFailed = false;
  if (req.body.use_ai) {
    const credits = creditsFor('jd');
    const check = checkAiLimit(req.teacher, credits);
    if (!check.allowed) return res.redirect(back(here, check.message) + '#add-job');
    try {
      const meter = {};
      const aiSkills = await extractSkillsAI(cohort.domain, jd, meter);
      recordAiUsage(req.teacher, { feature: 'jd', credits, meter });
      if (aiSkills.length) {
        skills = [...new Set([...aiSkills, ...skills])];
        source = 'ai';
      }
    } catch (err) {
      console.error('[campus] AI skill extraction failed:', err.message);
      aiFailed = true;
    }
  }
  const id = db
    .prepare('INSERT INTO campus_jobs (cohort_id, company, role, location, salary, jd_text, skills_json, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(cohort.id, clip(req.body.company, 120), role, clip(req.body.location, 80), clip(req.body.salary, 60), jd, JSON.stringify(skills), source).lastInsertRowid;
  // Let staff check the skills found (or pick them if none were).
  res.redirect(`/campus/jobs/${id}?new=1${aiFailed ? '&ai=failed' : ''}`);
});

function getJobFor(teacher, id) {
  const j = db.prepare('SELECT * FROM campus_jobs WHERE id = ?').get(id);
  const cohort = j && getCohortFor(teacher, j.cohort_id);
  return cohort ? { job: { ...j, skills: parse(j.skills_json, []) }, cohort } : null;
}

router.get('/campus/jobs/:id', requireTeacher, (req, res) => {
  const found = getJobFor(req.teacher, req.params.id);
  if (!found) return res.status(404).send('Not found');
  const domain = getDomain(found.cohort.domain);
  res.render('campus_job', {
    teacher: req.teacher,
    ...found,
    domain,
    isNew: !!req.query.new,
    error: req.query.error || (req.query.ai === 'failed' ? 'AI could not read this job description right now, so no credit was used. The skills below were found by keyword — check them.' : null)
  });
});

router.post('/campus/jobs/:id', requireTeacher, (req, res) => {
  const found = getJobFor(req.teacher, req.params.id);
  if (!found) return res.status(404).send('Not found');
  const domain = getDomain(found.cohort.domain);
  const picked = [].concat(req.body.skills || []).filter((k) => domain.skills[k]);
  if (!picked.length) return res.redirect(back(`/campus/jobs/${found.job.id}`, 'Tick at least one skill this job needs.'));
  // Keep the order skills were already in (importance), new ticks at the end.
  const ordered = [...found.job.skills.filter((k) => picked.includes(k)), ...picked.filter((k) => !found.job.skills.includes(k))];
  const role = clip(req.body.role, 120) || found.job.role;
  db.prepare('UPDATE campus_jobs SET company = ?, role = ?, location = ?, salary = ?, skills_json = ? WHERE id = ?').run(
    clip(req.body.company, 120),
    role,
    clip(req.body.location, 80),
    clip(req.body.salary, 60),
    JSON.stringify(ordered),
    found.job.id
  );
  res.redirect(back(`/campus/cohorts/${found.cohort.id}`, `Saved “${role}”.`, 'ok') + '#jobs');
});

router.post('/campus/jobs/:id/delete', requireTeacher, (req, res) => {
  const found = getJobFor(req.teacher, req.params.id);
  if (!found) return res.status(404).send('Not found');
  db.prepare('DELETE FROM campus_jobs WHERE id = ?').run(found.job.id);
  res.redirect(back(`/campus/cohorts/${found.cohort.id}`, 'Job removed. Students who had it as their target need a new one.', 'ok') + '#jobs');
});

function getStudentFor(teacher, id) {
  const s = db.prepare('SELECT * FROM campus_students WHERE id = ?').get(id);
  const cohort = s && getCohortFor(teacher, s.cohort_id);
  return cohort ? { student: s, cohort } : null;
}

// The placement officer approves or changes a student's target job.
router.post('/campus/students/:id/target', requireTeacher, (req, res) => {
  const found = getStudentFor(req.teacher, req.params.id);
  if (!found) return res.status(404).send('Not found');
  const job = db.prepare('SELECT id FROM campus_jobs WHERE id = ? AND cohort_id = ?').get(req.body.job_id, found.cohort.id);
  db.prepare("UPDATE campus_students SET target_job_id = ?, updated_at = datetime('now') WHERE id = ?").run(job ? job.id : null, found.student.id);
  res.redirect(`/campus/cohorts/${found.cohort.id}#students`);
});

// Opens WhatsApp with this week's nudge for one student, and logs when it was sent.
router.post('/campus/students/:id/nudge', requireTeacher, (req, res) => {
  const found = getStudentFor(req.teacher, req.params.id);
  if (!found) return res.status(404).send('Not found');
  const { cohort } = found;
  const s = studentView(cohort, found.student, jobsOf(cohort.id));
  const to = waNumber(s.phone);
  if (!to) return res.redirect(back(`/campus/cohorts/${cohort.id}`, `${s.name} has no phone number on their profile.`) + '#students');
  const page = `${SITE_ORIGIN}/cx/s/${s.token}`;
  let text;
  if (!s.rated) text = `Hi ${s.name}, please fill in your skill board on CampusOne so we can set your target job: ${page}`;
  else if (!s.target) text = `Hi ${s.name}, pick your target job on CampusOne this week: ${page}`;
  else if (s.band.key === 'ready') text = `Hi ${s.name}, you're ready for ${s.target.role}${s.target.company ? ' at ' + s.target.company : ''} (${s.score}/100). Update your resume and we'll put you forward: ${page}/resume`;
  else {
    const g = s.match.gaps[0];
    text = `Hi ${s.name}, your CampusOne readiness for ${s.target.role} is ${s.score}/100. This week, work on ${g.name}: ${g.practice} Your plan: ${page}`;
  }
  db.prepare('UPDATE campus_students SET last_nudged_at = ? WHERE id = ?').run(new Date().toISOString(), s.id);
  res.redirect(`https://wa.me/${to}?text=${encodeURIComponent(text)}`);
});

router.get('/campus/cohorts/:id/export.csv', requireTeacher, (req, res) => {
  const cohort = getCohortFor(req.teacher, req.params.id);
  if (!cohort) return res.status(404).send('Not found');
  const jobs = jobsOf(cohort.id);
  const rows = db.prepare('SELECT * FROM campus_students WHERE cohort_id = ? ORDER BY name').all(cohort.id).map((s) => studentView(cohort, s, jobs));
  const cell = (v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
  const lines = [['Name', 'Roll no', 'Phone', 'Email', 'Degree', 'Target job', 'Company', 'Readiness', 'Status', 'Skills met', 'Top gap'].map(cell).join(',')];
  rows.forEach((s) =>
    lines.push(
      [s.name, s.roll_no, s.phone, s.email, s.degree, s.target ? s.target.role : '', s.target ? s.target.company : '', s.target ? s.score : '', s.target ? s.band.label : 'No target', s.match ? `${s.match.met}/${s.match.total}` : '', s.match && s.match.gaps[0] ? s.match.gaps[0].name : '']
        .map(cell)
        .join(',')
    )
  );
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="campusone-${cohort.code}.csv"`);
  res.send('﻿' + lines.join('\n'));
});

// ---------------------------------------------------------------- students

router.get('/cx', (req, res) => {
  const code = clip(req.query.code, 8).toUpperCase();
  if (code) return res.redirect(`/cx/${encodeURIComponent(code)}`);
  res.render('campus_join', { cohort: null, form: {}, error: null });
});

const cohortByCode = (code) => db.prepare('SELECT * FROM campus_cohorts WHERE code = ?').get(String(code || '').toUpperCase());

router.get('/cx/:code', (req, res) => {
  const cohort = cohortByCode(req.params.code);
  if (!cohort) return res.render('campus_join', { cohort: null, form: {}, error: 'That code was not found. Check it with your placement officer.' });
  res.render('campus_join', { cohort, domainName: getDomain(cohort.domain).name, form: {}, error: null });
});

router.post('/cx/:code', (req, res) => {
  const cohort = cohortByCode(req.params.code);
  if (!cohort) return res.status(404).send('Not found');
  const form = req.body;
  const render = (error) => res.render('campus_join', { cohort, domainName: getDomain(cohort.domain).name, form, error });
  if (!cohort.open) return render('This group is closed. Ask your placement officer to reopen it.');
  const name = clip(form.name, 80);
  const phone = clip(form.phone, 20).replace(/[^\d+]/g, '');
  if (!name) return render('Enter your full name.');
  if (phone.replace(/\D/g, '').length < 10) return render('Enter your 10-digit mobile number — it is how you get back to your page.');
  // Same phone in the same group = the same student coming back.
  const existing = db.prepare('SELECT token FROM campus_students WHERE cohort_id = ? AND phone = ?').get(cohort.id, phone);
  if (existing) return res.redirect(`/cx/s/${existing.token}`);
  const token = newToken();
  db.prepare('INSERT INTO campus_students (cohort_id, token, name, roll_no, phone, email, degree) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
    cohort.id,
    token,
    name,
    clip(form.roll_no, 20),
    phone,
    clip(form.email, 120),
    clip(form.degree, 80)
  );
  res.redirect(`/cx/s/${token}?welcome=1`);
});

function loadStudent(token) {
  const s = db.prepare('SELECT * FROM campus_students WHERE token = ?').get(token);
  if (!s) return null;
  const cohort = db.prepare('SELECT * FROM campus_cohorts WHERE id = ?').get(s.cohort_id);
  const jobs = jobsOf(cohort.id);
  return { cohort, jobs, domain: getDomain(cohort.domain), s: studentView(cohort, s, jobs) };
}

router.get('/cx/s/:token', (req, res) => {
  const ctx = loadStudent(req.params.token);
  if (!ctx) return res.status(404).send('This link is not valid. Ask your placement officer for your group code.');
  const { cohort, jobs, domain, s } = ctx;
  res.render('campus_student', {
    ...ctx,
    levels: LEVELS,
    jobReady: JOB_READY_LEVEL,
    ranked: s.rated ? rankJobs(cohort.domain, s.skills, jobs) : [],
    // Skills on the board: every skill any of this group's jobs asks for, then the rest of the domain.
    boardSkills: [...new Set([...jobs.flatMap((j) => j.skills), ...Object.keys(domain.skills)])].filter((k) => domain.skills[k]).map((k) => ({ key: k, ...domain.skills[k] })),
    pageUrl: `${SITE_ORIGIN}/cx/s/${s.token}`,
    welcome: !!req.query.welcome,
    ok: req.query.ok || null
  });
});

router.post('/cx/s/:token/skills', (req, res) => {
  const ctx = loadStudent(req.params.token);
  if (!ctx) return res.status(404).send('Not found');
  const { cohort, jobs, domain, s } = ctx;
  const skills = {};
  Object.keys(domain.skills).forEach((k) => {
    const v = parseInt(req.body['skill_' + k], 10);
    if (v >= 0 && v <= 4) skills[k] = v;
  });
  // Bottom-up: the first time, start the student on the job they match best.
  let target = s.target_job_id;
  if (!target && jobs.length) target = suggestTarget(cohort.domain, skills, jobs).id;
  db.prepare("UPDATE campus_students SET skills_json = ?, target_job_id = ?, updated_at = datetime('now') WHERE id = ?").run(JSON.stringify(skills), target || null, s.id);
  res.redirect(`/cx/s/${s.token}?ok=${encodeURIComponent(s.target_job_id ? 'Skill board saved.' : 'Skill board saved. We picked the job you match best as your starting target — change it below if you like.')}`);
});

router.post('/cx/s/:token/target', (req, res) => {
  const ctx = loadStudent(req.params.token);
  if (!ctx) return res.status(404).send('Not found');
  const job = ctx.jobs.find((j) => String(j.id) === String(req.body.job_id));
  if (job) db.prepare("UPDATE campus_students SET target_job_id = ?, updated_at = datetime('now') WHERE id = ?").run(job.id, ctx.s.id);
  res.redirect(`/cx/s/${ctx.s.token}?ok=${encodeURIComponent(job ? `Target set: ${job.role}.` : 'Pick a job from the list.')}`);
});

const RESUME_FIELDS = { headline: 120, email: 120, city: 60, links: 300, summary: 1200, skills: 800, projects: 3000, experience: 3000, education: 1500, certificates: 1000 };

router.get('/cx/s/:token/resume', (req, res) => {
  const ctx = loadStudent(req.params.token);
  if (!ctx) return res.status(404).send('Not found');
  const { cohort, s } = ctx;
  res.render('campus_resume', { ...ctx, check: resumeCheck(cohort.domain, s.target, s.resume), saved: !!req.query.saved });
});

router.post('/cx/s/:token/resume', (req, res) => {
  const ctx = loadStudent(req.params.token);
  if (!ctx) return res.status(404).send('Not found');
  const resume = {};
  Object.entries(RESUME_FIELDS).forEach(([k, n]) => (resume[k] = clip(req.body[k], n)));
  db.prepare("UPDATE campus_students SET resume_json = ?, updated_at = datetime('now') WHERE id = ?").run(JSON.stringify(resume), ctx.s.id);
  if (req.body.then === 'print') return res.redirect(`/cx/s/${ctx.s.token}/resume/print`);
  res.redirect(`/cx/s/${ctx.s.token}/resume?saved=1`);
});

router.get('/cx/s/:token/resume/print', (req, res) => {
  const ctx = loadStudent(req.params.token);
  if (!ctx) return res.status(404).send('Not found');
  res.render('campus_resume_print', ctx);
});

module.exports = router;
