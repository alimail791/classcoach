// CampusOne in the ClassCoach admin (Raise Academy only — admin session).
//   /admin/campus             every college's groups, usage, placements, fees due, company postings
//   /admin/campus/billing.csv pay-after-placement fees due per group, for invoicing
const express = require('express');
const db = require('../lib/db');
const { requireAdminSession } = require('../lib/auth');
const { getDomain } = require('../lib/campus/domains');
const { jobsOf, studentView } = require('../lib/campus/store');
const { placementSummary, slabFor, lpa, rupees, FEE_MODELS } = require('../lib/campus/placement');

const router = express.Router();

function allGroups() {
  return db
    .prepare(
      `SELECT c.*, COALESCE(a.name, t.name) AS owner_name, COALESCE(a.email, t.email) AS owner_email,
              COALESCE(col.name, i.name) AS institute_name
       FROM campus_cohorts c JOIN teachers t ON t.id = c.teacher_id
       LEFT JOIN institutes i ON i.id = t.institute_id
       LEFT JOIN campus_accounts a ON a.teacher_id = t.id
       LEFT JOIN campus_colleges col ON col.id = a.college_id
       ORDER BY c.created_at DESC`
    )
    .all()
    .map((c) => {
      const jobs = jobsOf(c.id);
      const students = db.prepare('SELECT * FROM campus_students WHERE cohort_id = ?').all(c.id).map((s) => studentView(c, s, jobs));
      const placed = students.filter((s) => s.placed_at);
      const last = db.prepare('SELECT MAX(updated_at) AS t FROM campus_students WHERE cohort_id = ?').get(c.id).t;
      return {
        ...c,
        domainName: getDomain(c.domain).name,
        students: students.length,
        rated: students.filter((s) => s.rated).length,
        verified: students.filter((s) => s.verifiedCount > 0).length,
        ready: students.filter((s) => s.band.key === 'ready').length,
        placement: placementSummary(students),
        fees: c.fee_model === 'ppa' ? placed.reduce((n, s) => n + slabFor(s.placed_ctc).fee, 0) : 0,
        pending: db.prepare("SELECT COUNT(*) AS n FROM campus_jobs WHERE cohort_id = ? AND status = 'pending'").get(c.id).n,
        postings: db.prepare("SELECT COUNT(*) AS n FROM campus_jobs WHERE cohort_id = ? AND source = 'recruiter'").get(c.id).n,
        lastActive: last || c.created_at
      };
    });
}

router.get('/admin/campus', requireAdminSession, (req, res) => {
  const groups = allGroups();
  const sum = (f) => groups.reduce((n, g) => n + f(g), 0);
  const count = (sql) => db.prepare(sql).get().n;
  const accounts = db
    .prepare(
      `SELECT col.*, (SELECT COUNT(*) FROM campus_accounts a WHERE a.college_id = col.id) AS people,
        (SELECT name || ' · ' || email || CASE WHEN phone != '' THEN ' · ' || phone ELSE '' END FROM campus_accounts a WHERE a.college_id = col.id AND a.role = 'principal' LIMIT 1) AS principal,
        (SELECT MAX(last_login_at) FROM campus_accounts a WHERE a.college_id = col.id) AS last_login
       FROM campus_colleges col ORDER BY col.created_at DESC`
    )
    .all();
  res.render('admin_campus', {
    accounts,
    groups,
    totals: {
      colleges: new Set(groups.map((g) => (g.college || g.owner_email).toLowerCase())).size,
      groups: groups.length,
      students: sum((g) => g.students),
      rated: sum((g) => g.rated),
      verified: sum((g) => g.verified),
      ready: sum((g) => g.ready),
      placed: sum((g) => g.placement.placed),
      fees: sum((g) => g.fees),
      ppaGroups: groups.filter((g) => g.fee_model === 'ppa').length,
      postings: sum((g) => g.postings),
      pending: sum((g) => g.pending),
      checks: count('SELECT COUNT(*) AS n FROM campus_skill_attempts WHERE completed_at IS NOT NULL'),
      coach: count("SELECT COUNT(*) AS n FROM campus_coach_msgs WHERE role = 'student'"),
      companies: count('SELECT COUNT(*) AS n FROM campus_companies')
    },
    postings: db
      .prepare(
        `SELECT j.*, c.title AS group_title, c.college FROM campus_jobs j JOIN campus_cohorts c ON c.id = j.cohort_id
         WHERE j.source = 'recruiter' ORDER BY j.created_at DESC LIMIT 25`
      )
      .all(),
    placements: db
      .prepare(
        `SELECT s.name, s.degree, s.placed_company, s.placed_role, s.placed_ctc, s.placed_at, c.title AS group_title, c.college, c.fee_model
         FROM campus_students s JOIN campus_cohorts c ON c.id = s.cohort_id WHERE s.placed_at IS NOT NULL ORDER BY s.placed_at DESC LIMIT 25`
      )
      .all(),
    slabFor,
    lpa,
    rupees,
    FEE_MODELS
  });
});

router.get('/admin/campus/billing.csv', requireAdminSession, (req, res) => {
  const cell = (v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
  const lines = [['College', 'Group', 'Owner', 'Owner email', 'Fee model', 'Students', 'Placed', 'Median package (LPA)', 'Fees due (₹)'].map(cell).join(',')];
  allGroups().forEach((g) =>
    lines.push([g.college, g.title, g.owner_name, g.owner_email, FEE_MODELS[g.fee_model] || g.fee_model, g.students, g.placement.placed, g.placement.median || '', g.fees].map(cell).join(','))
  );
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', 'attachment; filename="campusone-billing.csv"');
  res.send('﻿' + lines.join('\n'));
});

module.exports = router;
