// CampusOne, part 2: company finder, "Hire from us", placements,
// pay-after-placement, accreditation export and the student's job coach.
//
// Staff (logged in):
//   /campus/cohorts/:id/companies       company finder list (add, paste CSV, status)
//   /campus/cohorts/:id/hiring          hire link, recruiter postings to approve,
//                                       shortlists, offers, placements, fees
//   /campus/cohorts/:id/settings        AI coach on/off, fee model, ready score
//   /campus/cohorts/:id/naac-placements.csv   placement list for IQAC One / NAAC 5.2.1
// Companies (no login):
//   /hire/:hireCode                     post a fresher opening to this college
//   /hire/r/:token                      the recruiter's private shortlist for one opening
// Students (token link):
//   /cx/s/:token/companies              companies in the domain
//   /cx/s/:token/coach                  job coach chat
const express = require('express');
const QRCode = require('qrcode');
const db = require('../lib/db');
const { requireTeacher } = require('../lib/auth');
const { checkAiLimit, recordAiUsage } = require('../lib/usage');
const { creditsFor } = require('../lib/credits');
const { getDomain } = require('../lib/campus/domains');
const { extractSkills, jobMatch, rankJobs } = require('../lib/campus/match');
const { SITE_ORIGIN, newToken, clip, back, getCohortFor, jobsOf, studentView, hireCodeOf } = require('../lib/campus/store');
const { PPA_SLABS, FEE_MODELS, slabFor, placementSummary, lpa, rupees } = require('../lib/campus/placement');
const coach = require('../lib/campus/coach');
const tests = require('../lib/campus/skill_tests');
const { starterFor } = require('../lib/campus/starter_companies');

const router = express.Router();

const COMPANY_STATUS = {
  partner: 'Hiring partner',
  contacted: 'Contacted',
  researching: 'Researching',
  not_hiring: 'Not hiring now'
};
const SHORTLIST_STATUS = { shortlisted: 'Shortlisted', interview: 'Interview', offer: 'Offer made', rejected: 'Not selected' };

const companiesOf = (cohortId) =>
  db
    .prepare(
      `SELECT * FROM campus_companies WHERE cohort_id = ?
       ORDER BY CASE status WHEN 'partner' THEN 0 WHEN 'contacted' THEN 1 WHEN 'researching' THEN 2 ELSE 3 END, name COLLATE NOCASE`
    )
    .all(cohortId);

// Add a company to the list, or update its details if the name is already there.
function upsertCompany(cohortId, c) {
  const name = clip(c.name, 120);
  if (!name) return false;
  const existing = db.prepare('SELECT * FROM campus_companies WHERE cohort_id = ? AND name = ? COLLATE NOCASE').get(cohortId, name);
  const status = COMPANY_STATUS[c.status] ? c.status : existing ? existing.status : 'researching';
  const v = {
    sector: clip(c.sector, 80),
    city: clip(c.city, 80),
    website: clip(c.website, 200),
    roles: clip(c.roles, 300),
    hiring_months: clip(c.hiring_months, 80),
    notes: clip(c.notes, 500)
  };
  if (existing) {
    db.prepare(
      `UPDATE campus_companies SET status = ?, sector = COALESCE(NULLIF(?, ''), sector), city = COALESCE(NULLIF(?, ''), city),
       website = COALESCE(NULLIF(?, ''), website), roles = COALESCE(NULLIF(?, ''), roles), hiring_months = COALESCE(NULLIF(?, ''), hiring_months),
       notes = COALESCE(NULLIF(?, ''), notes) WHERE id = ?`
    ).run(status, v.sector, v.city, v.website, v.roles, v.hiring_months, v.notes, existing.id);
  } else {
    db.prepare('INSERT INTO campus_companies (cohort_id, name, sector, city, website, roles, hiring_months, status, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
      cohortId,
      name,
      v.sector,
      v.city,
      v.website,
      v.roles,
      v.hiring_months,
      status,
      v.notes
    );
  }
  return true;
}

// Minimal CSV line parser (quotes, commas inside quotes).
function csvRows(text) {
  return String(text || '')
    .split(/\r?\n/)
    .filter((l) => l.trim())
    .map((line) => {
      const out = [];
      let cur = '';
      let q = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (q && ch === '"' && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else if (ch === '"') q = !q;
        else if (ch === ',' && !q) {
          out.push(cur.trim());
          cur = '';
        } else cur += ch;
      }
      out.push(cur.trim());
      return out;
    });
}

const studentsOf = (cohort, jobs) => db.prepare('SELECT * FROM campus_students WHERE cohort_id = ?').all(cohort.id).map((s) => studentView(cohort, s, jobs));

function staffCtx(req, res) {
  const cohort = getCohortFor(req.teacher, req.params.id);
  if (!cohort) {
    res.status(404).send('Not found');
    return null;
  }
  return cohort;
}

// ---------------------------------------------------------------- company finder (staff)

router.get('/campus/cohorts/:id/companies', requireTeacher, (req, res) => {
  const cohort = staffCtx(req, res);
  if (!cohort) return;
  const jobs = jobsOf(cohort.id);
  const companies = companiesOf(cohort.id).map((c) => ({
    ...c,
    jobs: jobs.filter((j) => j.company && j.company.toLowerCase() === c.name.toLowerCase()).length
  }));
  const counts = {};
  companies.forEach((c) => (counts[c.status] = (counts[c.status] || 0) + 1));
  res.render('campus_companies', {
    teacher: req.teacher,
    starterCount: starterFor(cohort.domain).length,
    cohort,
    domain: getDomain(cohort.domain),
    tab: 'companies',
    companies,
    counts,
    STATUS: COMPANY_STATUS,
    ok: req.query.ok || null,
    error: req.query.error || null
  });
});

router.post('/campus/cohorts/:id/companies', requireTeacher, (req, res) => {
  const cohort = staffCtx(req, res);
  if (!cohort) return;
  const here = `/campus/cohorts/${cohort.id}/companies`;
  if (!upsertCompany(cohort.id, req.body)) return res.redirect(back(here, 'Enter the company name.'));
  res.redirect(back(here, `Saved ${clip(req.body.name, 120)}.`, 'ok'));
});

// Paste rows from a spreadsheet: name, sector, city, website, fresher roles, hiring months
router.post('/campus/cohorts/:id/companies/import', requireTeacher, (req, res) => {
  const cohort = staffCtx(req, res);
  if (!cohort) return;
  const here = `/campus/cohorts/${cohort.id}/companies`;
  let rows = csvRows(req.body.csv).slice(0, 300);
  if (rows.length && /^(company|name)$/i.test(rows[0][0])) rows = rows.slice(1);
  let n = 0;
  rows.forEach((r) => {
    if (upsertCompany(cohort.id, { name: r[0], sector: r[1], city: r[2], website: r[3], roles: r[4], hiring_months: r[5] })) n++;
  });
  res.redirect(back(here, n ? `Added or updated ${n} compan${n === 1 ? 'y' : 'ies'}.` : 'No rows found — paste one company per line.', n ? 'ok' : 'error'));
});

// One click: add the domain's starter list (only names not already listed).
router.post('/campus/cohorts/:id/companies/starter', requireTeacher, (req, res) => {
  const cohort = staffCtx(req, res);
  if (!cohort) return;
  const have = new Set(companiesOf(cohort.id).map((c) => c.name.toLowerCase()));
  let n = 0;
  starterFor(cohort.domain).forEach((c) => {
    if (have.has(c.name.toLowerCase())) return;
    upsertCompany(cohort.id, { ...c, status: 'researching' });
    n++;
  });
  res.redirect(back(`/campus/cohorts/${cohort.id}/companies`, n ? `Added ${n} companies from the starter list. Check each one's current fresher hiring before contacting.` : 'The starter list is already added.', 'ok'));
});

function getCompanyFor(teacher, id) {
  const c = db.prepare('SELECT * FROM campus_companies WHERE id = ?').get(id);
  const cohort = c && getCohortFor(teacher, c.cohort_id);
  return cohort ? { company: c, cohort } : null;
}

router.post('/campus/companies/:id', requireTeacher, (req, res) => {
  const found = getCompanyFor(req.teacher, req.params.id);
  if (!found) return res.status(404).send('Not found');
  const status = COMPANY_STATUS[req.body.status] ? req.body.status : found.company.status;
  db.prepare('UPDATE campus_companies SET status = ?, notes = ? WHERE id = ?').run(status, clip(req.body.notes, 500), found.company.id);
  res.redirect(`/campus/cohorts/${found.cohort.id}/companies#c${found.company.id}`);
});

router.post('/campus/companies/:id/delete', requireTeacher, (req, res) => {
  const found = getCompanyFor(req.teacher, req.params.id);
  if (!found) return res.status(404).send('Not found');
  db.prepare('DELETE FROM campus_companies WHERE id = ?').run(found.company.id);
  res.redirect(back(`/campus/cohorts/${found.cohort.id}/companies`, `Removed ${found.company.name}.`, 'ok'));
});

// ---------------------------------------------------------------- hiring & placements (staff)

router.get('/campus/cohorts/:id/hiring', requireTeacher, async (req, res) => {
  const cohort = staffCtx(req, res);
  if (!cohort) return;
  const hireLink = `${SITE_ORIGIN}/hire/${hireCodeOf(cohort)}`;
  const all = jobsOf(cohort.id, { includePending: true });
  const live = all.filter((j) => j.status === 'live');
  const students = studentsOf(cohort, live);
  const byId = Object.fromEntries(students.map((s) => [s.id, s]));
  const shortlist = db
    .prepare('SELECT sl.* FROM campus_shortlist sl JOIN campus_jobs j ON j.id = sl.job_id WHERE j.cohort_id = ? ORDER BY sl.created_at')
    .all(cohort.id);
  // Openings companies have posted or staff added with a company name: these are what we shortlist for.
  const openings = live
    .filter((j) => j.source === 'recruiter' || j.company)
    .map((j) => {
      const listed = shortlist.filter((x) => x.job_id === j.id).map((x) => ({ ...x, student: byId[x.student_id], label: SHORTLIST_STATUS[x.status] })).filter((x) => x.student);
      const listedIds = new Set(listed.map((x) => x.student_id));
      // Best candidates for this opening who aren't shortlisted or placed yet.
      const candidates = students
        .filter((s) => s.rated && !s.placed_at && !listedIds.has(s.id))
        .map((s) => ({ s, m: jobMatch(cohort.domain, s.skills, j.skills) }))
        .sort((a, b) => b.m.pct - a.m.pct)
        .slice(0, 8);
      return { ...j, listed, candidates, recruiterLink: j.recruiter_token ? `${SITE_ORIGIN}/hire/r/${j.recruiter_token}` : null };
    });
  const placed = students.filter((s) => s.placed_at).sort((a, b) => (b.placed_at || '').localeCompare(a.placed_at || ''));
  res.render('campus_hiring', {
    teacher: req.teacher,
    cohort,
    domain: getDomain(cohort.domain),
    tab: 'hiring',
    hireLink,
    hireQr: await QRCode.toDataURL(hireLink, { margin: 1, width: 160 }),
    pending: all.filter((j) => j.status === 'pending'),
    openings,
    placed,
    notPlaced: students.filter((s) => !s.placed_at).sort((a, b) => a.name.localeCompare(b.name)),
    offers: shortlist.filter((x) => x.status === 'offer' && byId[x.student_id] && !byId[x.student_id].placed_at).map((x) => ({ ...x, student: byId[x.student_id], job: live.find((j) => j.id === x.job_id) })),
    summary: placementSummary(students),
    slabFor,
    PPA_SLABS,
    lpa,
    rupees,
    ok: req.query.ok || null,
    error: req.query.error || null
  });
});

function getJobFor(teacher, id) {
  const j = db.prepare('SELECT * FROM campus_jobs WHERE id = ?').get(id);
  const cohort = j && getCohortFor(teacher, j.cohort_id);
  return cohort ? { job: j, cohort } : null;
}

router.post('/campus/jobs/:id/approve', requireTeacher, (req, res) => {
  const found = getJobFor(req.teacher, req.params.id);
  if (!found) return res.status(404).send('Not found');
  db.prepare("UPDATE campus_jobs SET status = 'live' WHERE id = ?").run(found.job.id);
  if (found.job.company) upsertCompany(found.cohort.id, { name: found.job.company, status: 'partner' });
  res.redirect(back(`/campus/cohorts/${found.cohort.id}/hiring`, `Approved ${found.job.role} at ${found.job.company}. Students can now target it — shortlist the best matches below.`, 'ok'));
});

router.post('/campus/jobs/:id/shortlist', requireTeacher, (req, res) => {
  const found = getJobFor(req.teacher, req.params.id);
  if (!found) return res.status(404).send('Not found');
  const ids = [].concat(req.body.student_ids || []).map((n) => parseInt(n, 10)).filter(Boolean);
  const ok = db.prepare('SELECT id FROM campus_students WHERE id = ? AND cohort_id = ?');
  const ins = db.prepare('INSERT OR IGNORE INTO campus_shortlist (job_id, student_id) VALUES (?, ?)');
  let n = 0;
  ids.forEach((id) => {
    if (ok.get(id, found.cohort.id)) n += ins.run(found.job.id, id).changes;
  });
  if (n && !found.job.recruiter_token) db.prepare('UPDATE campus_jobs SET recruiter_token = ? WHERE id = ?').run(newToken(), found.job.id);
  res.redirect(back(`/campus/cohorts/${found.cohort.id}/hiring`, n ? `Shortlisted ${n} student${n === 1 ? '' : 's'} for ${found.job.role}. Send the company its shortlist link.` : 'Tick the students to shortlist.', n ? 'ok' : 'error') + `#job${found.job.id}`);
});

router.post('/campus/shortlist/:id/delete', requireTeacher, (req, res) => {
  const row = db.prepare('SELECT sl.*, j.cohort_id FROM campus_shortlist sl JOIN campus_jobs j ON j.id = sl.job_id WHERE sl.id = ?').get(req.params.id);
  const cohort = row && getCohortFor(req.teacher, row.cohort_id);
  if (!cohort) return res.status(404).send('Not found');
  db.prepare('DELETE FROM campus_shortlist WHERE id = ?').run(row.id);
  res.redirect(`/campus/cohorts/${cohort.id}/hiring#job${row.job_id}`);
});

router.post('/campus/students/:id/placed', requireTeacher, (req, res) => markPlaced(req, res, req.params.id));
// The placements form picks the student from a list.
router.post('/campus/cohorts/:id/placed', requireTeacher, (req, res) => {
  const cohort = staffCtx(req, res);
  if (!cohort) return;
  const s = db.prepare('SELECT id FROM campus_students WHERE id = ? AND cohort_id = ?').get(req.body.student, cohort.id);
  if (!s) return res.redirect(back(`/campus/cohorts/${cohort.id}/hiring`, 'Choose the student who was placed.') + '#placements');
  markPlaced(req, res, s.id);
});

function markPlaced(req, res, studentId) {
  const s = db.prepare('SELECT * FROM campus_students WHERE id = ?').get(studentId);
  const cohort = s && getCohortFor(req.teacher, s.cohort_id);
  if (!cohort) return res.status(404).send('Not found');
  const here = `/campus/cohorts/${cohort.id}/hiring`;
  if (req.body.clear) {
    db.prepare("UPDATE campus_students SET placed_company = '', placed_role = '', placed_ctc = NULL, placed_at = NULL WHERE id = ?").run(s.id);
    return res.redirect(back(here, `Removed ${s.name}'s placement.`, 'ok') + '#placements');
  }
  const company = clip(req.body.company, 120);
  const ctc = parseFloat(req.body.ctc);
  if (!company || !(ctc > 0 && ctc < 200)) return res.redirect(back(here, 'Enter the company and the salary in lakh per year (e.g. 4.5).') + '#placements');
  const date = /^\d{4}-\d{2}-\d{2}$/.test(req.body.date || '') ? req.body.date : new Date().toISOString().slice(0, 10);
  db.prepare('UPDATE campus_students SET placed_company = ?, placed_role = ?, placed_ctc = ?, placed_at = ? WHERE id = ?').run(company, clip(req.body.role, 120), ctc, date, s.id);
  upsertCompany(cohort.id, { name: company, status: 'partner' });
  res.redirect(back(here, `Marked ${s.name} as placed at ${company}.`, 'ok') + '#placements');
}

// Placement list in the shape accreditation forms ask for (NAAC criterion
// 5.2.1 / NIRF placement data) — import into IQAC One or attach as evidence.
router.get('/campus/cohorts/:id/naac-placements.csv', requireTeacher, (req, res) => {
  const cohort = staffCtx(req, res);
  if (!cohort) return;
  const rows = db.prepare('SELECT * FROM campus_students WHERE cohort_id = ? AND placed_at IS NOT NULL ORDER BY placed_at').all(cohort.id);
  const cell = (v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
  const year = (d) => {
    const y = parseInt(d.slice(0, 4), 10);
    return parseInt(d.slice(5, 7), 10) >= 6 ? `${y}-${String(y + 1).slice(2)}` : `${y - 1}-${String(y).slice(2)}`;
  };
  const lines = [['Year', 'Name of student placed', 'Roll no', 'Program graduated from', 'Name of the employer', 'Role', 'Pay package (₹ lakh per annum)', 'Date of offer', 'College'].map(cell).join(',')];
  rows.forEach((s) => lines.push([year(s.placed_at), s.name, s.roll_no, s.degree, s.placed_company, s.placed_role, s.placed_ctc, s.placed_at, cohort.college].map(cell).join(',')));
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="naac-placements-${cohort.code}.csv"`);
  res.send('﻿' + lines.join('\n'));
});

// ---------------------------------------------------------------- settings (staff)

router.get('/campus/cohorts/:id/settings', requireTeacher, (req, res) => {
  const cohort = staffCtx(req, res);
  if (!cohort) return;
  res.render('campus_settings', {
    teacher: req.teacher,
    cohort,
    domain: getDomain(cohort.domain),
    tab: 'settings',
    FEE_MODELS,
    PPA_SLABS,
    rupees,
    dailyLimit: coach.DAILY_AI_LIMIT,
    coachCredits: creditsFor('coach'),
    ok: req.query.ok || null
  });
});

router.post('/campus/cohorts/:id/settings', requireTeacher, (req, res) => {
  const cohort = staffCtx(req, res);
  if (!cohort) return;
  const threshold = Math.min(100, Math.max(50, parseInt(req.body.ready_threshold, 10) || cohort.ready_threshold));
  db.prepare('UPDATE campus_cohorts SET title = ?, college = ?, ready_threshold = ?, coach_ai = ?, fee_model = ? WHERE id = ?').run(
    clip(req.body.title, 120) || cohort.title,
    clip(req.body.college, 160),
    threshold,
    req.body.coach_ai ? 1 : 0,
    FEE_MODELS[req.body.fee_model] ? req.body.fee_model : cohort.fee_model,
    cohort.id
  );
  res.redirect(back(`/campus/cohorts/${cohort.id}/settings`, 'Settings saved.', 'ok'));
});

// ---------------------------------------------------------------- "Hire from us" (companies, no login)

const cohortByHireCode = (code) => db.prepare('SELECT * FROM campus_cohorts WHERE hire_code = ?').get(String(code || '').toUpperCase());

router.get('/hire/:code', (req, res) => {
  const cohort = cohortByHireCode(req.params.code);
  if (!cohort) return res.status(404).send('This hiring link is not valid. Ask the college placement cell for a new one.');
  const students = db.prepare('SELECT COUNT(*) AS n FROM campus_students WHERE cohort_id = ?').get(cohort.id).n;
  res.render('campus_hire', { cohort, domain: getDomain(cohort.domain), students, form: {}, error: null, done: null });
});

router.post('/hire/:code', (req, res) => {
  const cohort = cohortByHireCode(req.params.code);
  if (!cohort) return res.status(404).send('Not found');
  const f = req.body;
  const domain = getDomain(cohort.domain);
  const students = db.prepare('SELECT COUNT(*) AS n FROM campus_students WHERE cohort_id = ?').get(cohort.id).n;
  const render = (error, done) => res.render('campus_hire', { cohort, domain, students, form: f, error, done });
  if (f.website) return render(null, { role: '' }); // honeypot field — bots fill it
  const company = clip(f.company, 120);
  const role = clip(f.role, 120);
  const jd = clip(f.jd_text, 12000);
  const email = clip(f.recruiter_email, 120);
  if (!company || !role) return render('Enter your company name and the job title.');
  if (!clip(f.recruiter_name, 80) || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return render('Enter your name and a work email so the placement cell can reach you.');
  if (jd.length < 40) return render('Add the job description (at least a few lines) — students are matched on the skills in it.');
  const token = newToken();
  db.prepare(
    `INSERT INTO campus_jobs (cohort_id, company, role, location, salary, jd_text, skills_json, source, status, openings, recruiter_name, recruiter_email, recruiter_phone, recruiter_token)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'recruiter', 'pending', ?, ?, ?, ?, ?)`
  ).run(
    cohort.id,
    company,
    role,
    clip(f.location, 80),
    clip(f.salary, 60),
    jd,
    JSON.stringify(extractSkills(cohort.domain, jd)),
    parseInt(f.openings, 10) || null,
    clip(f.recruiter_name, 80),
    email,
    clip(f.recruiter_phone, 20),
    token
  );
  upsertCompany(cohort.id, { name: company, status: 'contacted', website: f.company_site, city: f.location });
  render(null, { role, link: `${SITE_ORIGIN}/hire/r/${token}` });
});

function loadRecruiter(token) {
  const job = db.prepare('SELECT * FROM campus_jobs WHERE recruiter_token = ?').get(token);
  if (!job) return null;
  const cohort = db.prepare('SELECT * FROM campus_cohorts WHERE id = ?').get(job.cohort_id);
  const skills = JSON.parse(job.skills_json || '[]');
  const domain = getDomain(cohort.domain);
  const rows = db
    .prepare('SELECT sl.id AS sl_id, sl.status AS sl_status, s.* FROM campus_shortlist sl JOIN campus_students s ON s.id = sl.student_id WHERE sl.job_id = ? ORDER BY sl.created_at')
    .all(job.id)
    .map((r) => {
      const v = studentView(cohort, r, []);
      const m = jobMatch(cohort.domain, v.skills, skills);
      return { ...v, slId: r.sl_id, slStatus: r.sl_status, label: SHORTLIST_STATUS[r.sl_status], m };
    });
  return { job: { ...job, skills, skillNames: skills.filter((k) => domain.skills[k]).map((k) => domain.skills[k].name) }, cohort, domain, rows };
}

router.get('/hire/r/:token', (req, res) => {
  const ctx = loadRecruiter(req.params.token);
  if (!ctx) return res.status(404).send('This link is not valid.');
  res.render('campus_recruiter', { ...ctx, STATUS: SHORTLIST_STATUS, token: req.params.token });
});

router.post('/hire/r/:token/candidates/:slId', (req, res) => {
  const ctx = loadRecruiter(req.params.token);
  if (!ctx) return res.status(404).send('Not found');
  const row = ctx.rows.find((r) => String(r.slId) === String(req.params.slId));
  if (row && SHORTLIST_STATUS[req.body.status]) {
    db.prepare("UPDATE campus_shortlist SET status = ?, updated_at = datetime('now') WHERE id = ?").run(req.body.status, row.slId);
  }
  res.redirect(`/hire/r/${req.params.token}#s${req.params.slId}`);
});

router.get('/hire/r/:token/candidates/:slId/resume', (req, res) => {
  const ctx = loadRecruiter(req.params.token);
  const row = ctx && ctx.rows.find((r) => String(r.slId) === String(req.params.slId));
  if (!row) return res.status(404).send('Not found');
  res.render('campus_resume_print', { s: row, cohort: ctx.cohort, readOnly: true, backUrl: `/hire/r/${req.params.token}` });
});

// ---------------------------------------------------------------- students: companies & coach

function loadStudent(token) {
  const raw = db.prepare('SELECT * FROM campus_students WHERE token = ?').get(token);
  if (!raw) return null;
  const cohort = db.prepare('SELECT * FROM campus_cohorts WHERE id = ?').get(raw.cohort_id);
  const jobs = jobsOf(cohort.id);
  const s = studentView(cohort, raw, jobs);
  return { cohort, jobs, s, domain: getDomain(cohort.domain), ranked: s.rated ? rankJobs(cohort.domain, s.skills, jobs) : [], companies: companiesOf(cohort.id).filter((c) => c.status !== 'not_hiring') };
}

router.get('/cx/s/:token/companies', (req, res) => {
  const ctx = loadStudent(req.params.token);
  if (!ctx) return res.status(404).send('Not found');
  const { companies, ranked } = ctx;
  const list = companies.map((c) => ({
    ...c,
    statusLabel: COMPANY_STATUS[c.status],
    jobs: ranked.filter((r) => r.job.company && r.job.company.toLowerCase() === c.name.toLowerCase())
  }));
  res.render('campus_student_companies', { ...ctx, list });
});

const today = () => new Date().toISOString().slice(0, 10);

router.get('/cx/s/:token/coach', (req, res) => {
  const ctx = loadStudent(req.params.token);
  if (!ctx) return res.status(404).send('Not found');
  const msgs = db.prepare('SELECT * FROM campus_coach_msgs WHERE student_id = ? ORDER BY id DESC LIMIT 30').all(ctx.s.id).reverse();
  const used = ctx.s.coach_day === today() ? ctx.s.coach_count : 0;
  res.render('campus_coach', { ...ctx, msgs, quick: coach.QUICK, aiOn: !!ctx.cohort.coach_ai, aiLeft: Math.max(0, coach.DAILY_AI_LIMIT - used) });
});

router.post('/cx/s/:token/coach', async (req, res) => {
  const ctx = loadStudent(req.params.token);
  if (!ctx) return res.status(404).send('Not found');
  const question = clip(req.body.q, 600);
  if (!question) return res.redirect(`/cx/s/${ctx.s.token}/coach`);
  const plan = coach.planContext(ctx);
  const history = db.prepare('SELECT role, text FROM campus_coach_msgs WHERE student_id = ? ORDER BY id DESC LIMIT 6').all(ctx.s.id).reverse();
  let answer = null;
  const used = ctx.s.coach_day === today() ? ctx.s.coach_count : 0;
  if (ctx.cohort.coach_ai && used < coach.DAILY_AI_LIMIT) {
    // AI answers are paid from the group owner's AI credits.
    const owner = db.prepare('SELECT * FROM teachers WHERE id = ?').get(ctx.cohort.teacher_id);
    const credits = creditsFor('coach');
    if (owner && checkAiLimit(owner, credits).allowed) {
      try {
        const meter = {};
        answer = await coach.aiReply(plan, history, question, meter);
        recordAiUsage(owner, { feature: 'coach', credits, meter });
        db.prepare('UPDATE campus_students SET coach_day = ?, coach_count = ? WHERE id = ?').run(today(), used + 1, ctx.s.id);
      } catch (err) {
        console.error('[campus] coach AI failed:', err.message);
        answer = null;
      }
    }
  }
  if (!answer) answer = coach.ruleReply(plan, question);
  const ins = db.prepare('INSERT INTO campus_coach_msgs (student_id, role, text) VALUES (?, ?, ?)');
  ins.run(ctx.s.id, 'student', question);
  ins.run(ctx.s.id, 'coach', answer);
  res.redirect(`/cx/s/${ctx.s.token}/coach#end`);
});

// ---------------------------------------------------------------- students: skill checks

const RETAKE_HOURS = 24;

function lastAttempt(studentId, skill) {
  return db.prepare('SELECT * FROM campus_skill_attempts WHERE student_id = ? AND skill = ? AND completed_at IS NOT NULL ORDER BY id DESC LIMIT 1').get(studentId, skill);
}
const hoursSince = (sqlTime) => (Date.now() - new Date(sqlTime.replace(' ', 'T') + 'Z').getTime()) / 36e5;

router.get('/cx/s/:token/check/:skill', (req, res) => {
  const ctx = loadStudent(req.params.token);
  if (!ctx) return res.status(404).send('Not found');
  const { s, domain } = ctx;
  const skill = req.params.skill;
  if (!domain.skills[skill] || !tests.hasTest(skill)) return res.status(404).send('There is no skill check for this skill yet.');
  const last = lastAttempt(s.id, skill);
  if (last && hoursSince(last.completed_at) < RETAKE_HOURS) {
    return res.render('campus_skill_check', { ...ctx, skill, skillName: domain.skills[skill].name, questions: null, last, retakeIn: Math.ceil(RETAKE_HOURS - hoursSince(last.completed_at)) });
  }
  // Reuse an unfinished attempt so a refresh doesn't reshuffle the questions.
  let attempt = db.prepare('SELECT * FROM campus_skill_attempts WHERE student_id = ? AND skill = ? AND completed_at IS NULL ORDER BY id DESC LIMIT 1').get(s.id, skill);
  if (!attempt) {
    const id = db.prepare('INSERT INTO campus_skill_attempts (student_id, skill, picked_json) VALUES (?, ?, ?)').run(s.id, skill, JSON.stringify(tests.pickQuestions(skill))).lastInsertRowid;
    attempt = db.prepare('SELECT * FROM campus_skill_attempts WHERE id = ?').get(id);
  }
  const picked = JSON.parse(attempt.picked_json);
  const questions = picked.map((qi) => ({ q: tests.BANK[skill][qi].q, options: tests.BANK[skill][qi].options }));
  res.render('campus_skill_check', { ...ctx, skill, skillName: domain.skills[skill].name, questions, attemptId: attempt.id, last: null, retakeIn: 0 });
});

router.post('/cx/s/:token/check/:skill', (req, res) => {
  const ctx = loadStudent(req.params.token);
  if (!ctx) return res.status(404).send('Not found');
  const { s, domain } = ctx;
  const skill = req.params.skill;
  const attempt = db.prepare('SELECT * FROM campus_skill_attempts WHERE id = ? AND student_id = ? AND skill = ? AND completed_at IS NULL').get(req.body.attempt, s.id, skill);
  if (!attempt || !domain.skills[skill]) return res.redirect(`/cx/s/${s.token}#skills`);
  const picked = JSON.parse(attempt.picked_json);
  const result = tests.grade(skill, picked, picked.map((_, n) => req.body['q' + n]));
  db.prepare("UPDATE campus_skill_attempts SET correct = ?, completed_at = datetime('now') WHERE id = ?").run(result.correct, attempt.id);
  const verified = { ...s.verified, [skill]: { level: result.level, correct: result.correct, total: result.total, at: new Date().toISOString().slice(0, 10) } };
  db.prepare("UPDATE campus_students SET verified_json = ?, updated_at = datetime('now') WHERE id = ?").run(JSON.stringify(verified), s.id);
  const levelName = ['Not started', 'Heard of it', 'Basic', 'Job-ready', 'Strong'][result.level];
  const msg = `${domain.skills[skill].name}: ${result.correct} of ${result.total} correct — verified as ${levelName}.${result.level < 3 ? ' Work on it and retake the check tomorrow.' : ''}`;
  res.redirect(`/cx/s/${s.token}?ok=${encodeURIComponent(msg)}#skills`);
});

module.exports = router;
