// Shared CampusOne helpers for routes/campus.js and routes/campus_hiring.js.
const crypto = require('crypto');
const db = require('../db');
const { jobMatch, band } = require('./match');

// Links CampusOne shares (student join, hire-from-us) use CampusOne's own address.
const SITE_ORIGIN = (process.env.CAMPUS_ORIGIN || 'https://campus.classcoach.in').replace(/\/$/, '');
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
const back = (path, msg, key = 'error') => `${path}${path.includes('?') ? '&' : '?'}${key}=${encodeURIComponent(msg)}`;

// Cohorts this teacher may see: their own, or (institute admin) any teacher's in the institute.
function getCohortFor(teacher, id) {
  const c = db.prepare('SELECT * FROM campus_cohorts WHERE id = ?').get(id);
  if (!c) return null;
  if (c.teacher_id === teacher.id) return c;
  // CampusOne principal: every group in the college.
  if (require('./accounts').visibleTeacherIds(teacher).includes(c.teacher_id)) return c;
  if (teacher.institute_id && teacher.institute_role === 'owner') {
    const t = db.prepare('SELECT institute_id FROM teachers WHERE id = ?').get(c.teacher_id);
    if (t && t.institute_id === teacher.institute_id) return c;
  }
  return null;
}

// Target jobs of a cohort. Students only ever see live ones; a recruiter's
// posting stays 'pending' until staff approve it.
const jobsOf = (cohortId, { includePending = false } = {}) =>
  db
    .prepare(`SELECT * FROM campus_jobs WHERE cohort_id = ? ${includePending ? '' : "AND status = 'live'"} ORDER BY created_at, id`)
    .all(cohortId)
    .map((j) => ({ ...j, skills: parse(j.skills_json, []) }));

// One student's numbers: target job, match against it, readiness band.
function studentView(cohort, s, jobs) {
  const selfSkills = parse(s.skills_json, {});
  const verified = parse(s.verified_json || '{}', {});
  // A skill check result replaces the self-rating for that skill.
  const skills = { ...selfSkills };
  Object.entries(verified).forEach(([k, v]) => (skills[k] = v.level));
  const target = jobs.find((j) => j.id === s.target_job_id) || null;
  const match = target ? jobMatch(cohort.domain, skills, target.skills) : null;
  const score = match ? match.pct : 0;
  return { ...s, skills, selfSkills, verified, verifiedCount: Object.keys(verified).length, resume: parse(s.resume_json, {}), rated: Object.keys(selfSkills).length > 0, target, match, score, band: band(score, cohort.ready_threshold) };
}

const waNumber = (phone) => {
  const d = String(phone || '').replace(/\D/g, '');
  if (d.length === 10) return '91' + d;
  return d.length >= 11 ? d : '';
};

// The cohort's "Hire from us" code, created the first time it is needed.
function hireCodeOf(cohort) {
  if (cohort.hire_code) return cohort.hire_code;
  let code = newCode();
  while (db.prepare('SELECT 1 FROM campus_cohorts WHERE hire_code = ?').get(code)) code = newCode();
  db.prepare('UPDATE campus_cohorts SET hire_code = ? WHERE id = ?').run(code, cohort.id);
  cohort.hire_code = code;
  return code;
}

module.exports = { SITE_ORIGIN, newCode, newToken, clip, parse, back, getCohortFor, jobsOf, studentView, waNumber, hireCodeOf };
