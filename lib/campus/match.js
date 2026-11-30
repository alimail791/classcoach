// CampusOne matching: job-description skill extraction, student-to-job match,
// readiness bands, gap plans and the resume keyword (ATS) check.
const { getDomain, JOB_READY_LEVEL } = require('./domains');
const ai = require('../ai');

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// True when `keyword` appears in `text` as a whole word / phrase.
function mentions(text, keyword) {
  const k = keyword.toLowerCase();
  const head = /^\w/.test(k) ? '\\b' : '';
  const tail = /\w$/.test(k) ? '\\b' : '';
  return new RegExp(head + escapeRe(k) + tail, 'i').test(text);
}

function skillMentioned(skill, text) {
  return [skill.name, ...skill.keywords].some((k) => mentions(text, k));
}

// Skills of a domain that a job description mentions (free, no AI).
function extractSkills(domainKey, jdText) {
  const d = getDomain(domainKey);
  const text = String(jdText || '');
  return Object.entries(d.skills)
    .filter(([, s]) => skillMentioned(s, text))
    .map(([key]) => key);
}

// The same with AI, for job descriptions that describe skills in their own
// words. Returns only keys that exist in the domain.
async function extractSkillsAI(domainKey, jdText, meter) {
  const d = getDomain(domainKey);
  const list = Object.entries(d.skills).map(([key, s]) => `${key}: ${s.name}`).join('\n');
  const prompt = `You map a job description to a fixed list of skills for ${d.name} entry-level hiring in India.

Skills (key: name):
${list}

Job description:
"""
${String(jdText).slice(0, 8000)}
"""

Reply with ONLY a JSON array of the skill keys this job clearly requires, most important first, at most 10. Use only keys from the list.`;
  const raw = await ai.complete(prompt, { meter, maxTokens: 300 });
  const keys = ai.extractJsonArray(raw);
  return [...new Set(keys.filter((k) => typeof k === 'string' && d.skills[k]))];
}

const levelOf = (studentSkills, key) => Math.max(0, Math.min(4, parseInt(studentSkills[key], 10) || 0));

// How well a student's skill board covers a job's skills.
// pct: each skill counts up to job-ready level (3), so "Strong" never hides a gap elsewhere.
function jobMatch(domainKey, studentSkills, jobSkills) {
  const d = getDomain(domainKey);
  const skills = (jobSkills || []).filter((k) => d.skills[k]);
  if (!skills.length) return { pct: 0, met: 0, total: 0, gaps: [], have: [] };
  let sum = 0;
  const gaps = [];
  const have = [];
  skills.forEach((key, i) => {
    const level = levelOf(studentSkills || {}, key);
    sum += Math.min(level, JOB_READY_LEVEL) / JOB_READY_LEVEL;
    const item = { key, name: d.skills[key].name, level, practice: d.skills[key].practice, order: i };
    if (level >= JOB_READY_LEVEL) have.push(item);
    else gaps.push({ ...item, deficit: JOB_READY_LEVEL - level });
  });
  // Biggest gap first; among equal gaps, the one the job lists first.
  gaps.sort((a, b) => b.deficit - a.deficit || a.order - b.order);
  return { pct: Math.round((sum / skills.length) * 100), met: have.length, total: skills.length, gaps, have };
}

// Ready at or above the cohort's threshold; Close within 25 points of it.
function band(score, threshold = 80) {
  if (score >= threshold) return { key: 'ready', label: 'Ready' };
  if (score >= threshold - 25) return { key: 'close', label: 'Close' };
  return { key: 'risk', label: 'At risk' };
}

// Every job ranked by how well this student matches it (best first).
function rankJobs(domainKey, studentSkills, jobs) {
  return jobs
    .map((j) => ({ job: j, match: jobMatch(domainKey, studentSkills, j.skills) }))
    .sort((a, b) => b.match.pct - a.match.pct);
}

// Bottom-up target: the best-matching job — reachable from where the student is now.
function suggestTarget(domainKey, studentSkills, jobs) {
  const ranked = rankJobs(domainKey, studentSkills, jobs);
  return ranked.length ? ranked[0].job : null;
}

// All resume text in one string, for the keyword check.
function resumeText(r) {
  return [r.headline, r.summary, r.skills, r.projects, r.experience, r.education, r.certificates].filter(Boolean).join('\n');
}

// ATS keyword check: which of the target job's skills the resume mentions.
function resumeCheck(domainKey, job, resume) {
  const d = getDomain(domainKey);
  const text = resumeText(resume || {});
  const rows = (job ? job.skills : []).filter((k) => d.skills[k]).map((k) => ({ key: k, name: d.skills[k].name, found: skillMentioned(d.skills[k], text) }));
  const found = rows.filter((r) => r.found).length;
  return { rows, found, total: rows.length, pct: rows.length ? Math.round((found / rows.length) * 100) : 0 };
}

module.exports = { extractSkills, extractSkillsAI, jobMatch, band, rankJobs, suggestTarget, resumeCheck, mentions };
