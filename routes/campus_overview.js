// CampusOne principal view: every group the user can see, on one page.
//   /campus/overview                       readiness by department, placements, hiring, fees
//   /campus/overview/naac-placements.csv   all groups' placements in one NAAC 5.2.1-style file
const express = require('express');
const db = require('../lib/db');
const { requireTeacher } = require('../lib/auth');
const { getDomain } = require('../lib/campus/domains');
const { jobsOf, studentView } = require('../lib/campus/store');
const { placementSummary, slabFor, lpa, rupees } = require('../lib/campus/placement');

const router = express.Router();

// Groups this user may see: their own, or (institute admin) every teacher's in the institute.
function visibleCohorts(t) {
  const owner = t.institute_id && t.institute_role === 'owner';
  return db
    .prepare(
      `SELECT * FROM campus_cohorts WHERE ${owner ? 'teacher_id IN (SELECT id FROM teachers WHERE institute_id = ?)' : 'teacher_id = ?'} ORDER BY title COLLATE NOCASE`
    )
    .all(owner ? t.institute_id : t.id);
}

function cohortStats(cohort) {
  const jobs = jobsOf(cohort.id);
  const students = db.prepare('SELECT * FROM campus_students WHERE cohort_id = ?').all(cohort.id).map((s) => studentView(cohort, s, jobs));
  const withTarget = students.filter((s) => s.target);
  const counts = { ready: 0, close: 0, risk: 0 };
  students.forEach((s) => counts[s.band.key]++);
  const gapCount = {};
  withTarget.forEach((s) => s.match.gaps.forEach((g) => (gapCount[g.name] = (gapCount[g.name] || 0) + 1)));
  const shortlisted = db
    .prepare('SELECT COUNT(DISTINCT sl.student_id) AS n FROM campus_shortlist sl JOIN campus_jobs j ON j.id = sl.job_id WHERE j.cohort_id = ?')
    .get(cohort.id).n;
  const verifiedStudents = students.filter((s) => s.verifiedCount > 0).length;
  return {
    cohort,
    domainName: getDomain(cohort.domain).name,
    students,
    total: students.length,
    rated: students.filter((s) => s.rated).length,
    counts,
    avg: withTarget.length ? Math.round(withTarget.reduce((n, s) => n + s.score, 0) / withTarget.length) : 0,
    gapCount,
    topGap: Object.entries(gapCount).sort((a, b) => b[1] - a[1])[0],
    placement: placementSummary(students),
    shortlisted,
    verifiedStudents,
    openings: jobs.filter((j) => j.source === 'recruiter').length,
    pending: db.prepare("SELECT COUNT(*) AS n FROM campus_jobs WHERE cohort_id = ? AND status = 'pending'").get(cohort.id).n,
    partners: db.prepare("SELECT COUNT(*) AS n FROM campus_companies WHERE cohort_id = ? AND status = 'partner'").get(cohort.id).n
  };
}

router.get('/campus/overview', requireTeacher, (req, res) => {
  const groups = visibleCohorts(req.teacher).map(cohortStats);
  const all = groups.flatMap((g) => g.students);
  const sum = (f) => groups.reduce((n, g) => n + f(g), 0);
  const gapCount = {};
  groups.forEach((g) => Object.entries(g.gapCount).forEach(([k, n]) => (gapCount[k] = (gapCount[k] || 0) + n)));
  const placed = all.filter((s) => s.placed_at);
  const ppaFees = groups.filter((g) => g.cohort.fee_model === 'ppa').reduce((n, g) => n + g.students.filter((s) => s.placed_at).reduce((m, s) => m + slabFor(s.placed_ctc).fee, 0), 0);
  // Placements by company, most hires first.
  const byCompany = {};
  placed.forEach((s) => {
    const k = s.placed_company;
    byCompany[k] = byCompany[k] || { name: k, n: 0, best: 0 };
    byCompany[k].n++;
    byCompany[k].best = Math.max(byCompany[k].best, Number(s.placed_ctc) || 0);
  });
  res.render('campus_overview', {
    teacher: req.teacher,
    groups,
    totals: {
      students: all.length,
      rated: sum((g) => g.rated),
      ready: sum((g) => g.counts.ready),
      close: sum((g) => g.counts.close),
      risk: sum((g) => g.counts.risk),
      shortlisted: sum((g) => g.shortlisted),
      verified: sum((g) => g.verifiedStudents),
      openings: sum((g) => g.openings),
      pending: sum((g) => g.pending),
      partners: sum((g) => g.partners)
    },
    placement: placementSummary(all),
    ppaFees,
    hasPpa: groups.some((g) => g.cohort.fee_model === 'ppa'),
    topGaps: Object.entries(gapCount).map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n).slice(0, 6),
    companies: Object.values(byCompany).sort((a, b) => b.n - a.n || b.best - a.best).slice(0, 8),
    lpa,
    rupees
  });
});

router.get('/campus/overview/naac-placements.csv', requireTeacher, (req, res) => {
  const cell = (v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
  const year = (d) => {
    const y = parseInt(d.slice(0, 4), 10);
    return parseInt(d.slice(5, 7), 10) >= 6 ? `${y}-${String(y + 1).slice(2)}` : `${y - 1}-${String(y).slice(2)}`;
  };
  const lines = [['Year', 'Name of student placed', 'Roll no', 'Program graduated from', 'Name of the employer', 'Role', 'Pay package (₹ lakh per annum)', 'Date of offer', 'Group', 'College'].map(cell).join(',')];
  visibleCohorts(req.teacher).forEach((c) => {
    db.prepare('SELECT * FROM campus_students WHERE cohort_id = ? AND placed_at IS NOT NULL ORDER BY placed_at').all(c.id).forEach((s) => {
      lines.push([year(s.placed_at), s.name, s.roll_no, s.degree, s.placed_company, s.placed_role, s.placed_ctc, s.placed_at, c.title, c.college].map(cell).join(','));
    });
  });
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', 'attachment; filename="naac-placements-all-groups.csv"');
  res.send('﻿' + lines.join('\n'));
});

module.exports = router;
