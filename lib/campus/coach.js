// The student's job coach. With AI switched on for the group it answers in
// its own words from the student's plan; otherwise (or when the daily limit
// or the owner's credits run out) it answers common questions from the plan.
const ai = require('../ai');
const { resumeCheck } = require('./match');

const DAILY_AI_LIMIT = 5; // AI answers per student per day

const QUICK = ['What should I do this week?', 'When will I be ready?', 'How do I improve my resume?', 'How do I prepare for the interview?', 'Which companies should I try?'];

function planContext({ cohort, s, ranked, companies }) {
  const gaps = s.match ? s.match.gaps : [];
  return {
    name: s.name.split(' ')[0],
    target: s.target ? `${s.target.role}${s.target.company ? ' at ' + s.target.company : ''}` : null,
    score: s.score,
    threshold: cohort.ready_threshold,
    gaps,
    have: s.match ? s.match.have.map((h) => h.name) : [],
    top: ranked.slice(0, 3).map((r) => `${r.job.role}${r.job.company ? ' (' + r.job.company + ')' : ''} ${r.match.pct}%`),
    partners: companies.filter((c) => c.status === 'partner').map((c) => c.name).slice(0, 8),
    resume: s.target ? resumeCheck(cohort.domain, s.target, s.resume) : null
  };
}

// Answers from the plan alone — no AI.
function ruleReply(ctx, question) {
  const q = String(question || '').toLowerCase();
  if (!ctx.target) return `Hi ${ctx.name}! First rate your skills on your career plan page — then I'll set a target job and a plan with you.`;
  const g = ctx.gaps[0];
  if (/ready|when|how long|score/.test(q)) {
    const need = Math.max(0, ctx.threshold - ctx.score);
    if (!need) return `You're at ${ctx.score}/100 for ${ctx.target} — that's ready. Polish your resume and tell your placement officer to put you forward.`;
    return `You're at ${ctx.score}/100 for ${ctx.target}; ready is ${ctx.threshold}, so you need ${need} more points. Each skill you take to job-ready adds points. Start with ${g.name}: ${g.practice}`;
  }
  if (/resume|cv/.test(q)) {
    if (!ctx.resume || !ctx.resume.total) return 'Open the resume builder from your plan page and fill in your summary, skills and projects.';
    const missing = ctx.resume.rows.filter((r) => !r.found).map((r) => r.name);
    return missing.length
      ? `Your resume mentions ${ctx.resume.found} of ${ctx.resume.total} skills the job asks for. Missing: ${missing.join(', ')}. Add the ones you really have, in the job's own words, and add one project with a number in it.`
      : 'Your resume covers every skill the job asks for. Keep it to one page, one column, and put your strongest project first.';
  }
  if (/interview|hr|mock/.test(q)) {
    return `For ${ctx.target}, expect questions on ${[...ctx.have.slice(0, 2), ...(g ? [g.name] : [])].join(', ')}. Prepare a 1-minute introduction, 2 project stories (problem, what you did, result) and why this company. Practise out loud with a friend twice before the day.`;
  }
  if (/compan|apply|job|hiring/.test(q)) {
    const parts = [`Your best matches right now: ${ctx.top.join('; ')}.`];
    if (ctx.partners.length) parts.push(`Companies hiring through your college: ${ctx.partners.join(', ')}.`);
    parts.push('Your placement officer shortlists you once you reach the ready score.');
    return parts.join(' ');
  }
  if (!g) return `You're job-ready on every skill for ${ctx.target}. This week: finish your resume and do one mock interview.`;
  return `This week, focus on ${g.name}. ${g.practice} Then update your skill board so your readiness goes up.`;
}

async function aiReply(ctx, history, question, meter) {
  const lines = history.slice(-6).map((m) => `${m.role === 'student' ? 'Student' : 'Coach'}: ${m.text}`).join('\n');
  const prompt = `You are a friendly job coach for an Indian college student preparing for campus placement. Reply in simple English, at most 120 words, no markdown headings. Be specific to their plan. Never promise a job or a salary, and never invent facts about companies. Suggest practice they can do this week.

Student: ${ctx.name}
Target job: ${ctx.target || 'not set yet'}
Readiness: ${ctx.score}/100 (ready at ${ctx.threshold})
Job-ready skills: ${ctx.have.join(', ') || 'none yet'}
Gaps, biggest first: ${ctx.gaps.map((g) => `${g.name} (practice: ${g.practice})`).join('; ') || 'none'}
Best-matching jobs: ${ctx.top.join('; ') || 'none'}
Companies hiring through the college: ${ctx.partners.join(', ') || 'none listed'}
Resume keyword match: ${ctx.resume ? `${ctx.resume.found}/${ctx.resume.total}` : 'n/a'}

Conversation so far:
${lines || '(none)'}

Student's new message: ${String(question).slice(0, 600)}

Coach:`;
  const text = await ai.complete(prompt, { meter, maxTokens: 400 });
  return String(text || '').trim().slice(0, 1500);
}

module.exports = { DAILY_AI_LIMIT, QUICK, planContext, ruleReply, aiReply };
