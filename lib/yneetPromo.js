// Weekly "YNeet for your students" email to ClassCoach teachers — every Thursday from
// 10 am India time. Each week picks the next item from WEEKS (rotating), with the
// teacher's own free YNeet practice link (sign-ups are credited to them in YNeet
// admin, "ClassCoach tutors" channel). Same unsubscribe as the blog roundup
// (teachers.blog_emails_opt_out). The WhatsApp version is sent by WA-bot
// (src/ccYneetPromo.js) with the same rotation. Runs on the live site only.
const db = require('./db');
const bulkMail = require('./bulkMail');
const { signUnsubscribeToken } = require('./unsubscribe');

const APP = () => process.env.APP_URL || process.env.SITE_ORIGIN || 'https://www.classcoach.in';
const FROM = () => process.env.DRIP_FROM || process.env.SMTP_FROM || process.env.RESEND_FROM || 'Akbar from ClassCoach <info@classcoach.in>';
const KEY = () => process.env.BULK_RESEND_API_KEY || process.env.RESEND_API_KEY || process.env.SMTP_PASS || '';
const META_KEY = 'yneet_promo_last_week';
const unsubUrl = (email) => `${APP()}/unsubscribe?email=${encodeURIComponent(email)}&token=${signUnsubscribeToken(email)}`;
const live = () => !!process.env.RAILWAY_ENVIRONMENT || process.env.NODE_ENV === 'production';

// Keep in step with WA-bot src/ccYneetPromo.js (same order, same topics). Every claim must be
// true on the live sites. `topic` picks the page; links go through the YNeet backend's
// /api/go/<topic> (clicks counted in the weekly growth summary, sign-ups credited to the teacher).
const WEEKS = [
  { topic: 'home', subject: 'Free NEET practice for your students',
    lead: 'Give your NEET students daily practice at home, free for 7 days.',
    points: ['70,000+ NEET questions with explanations', 'NEET previous-year papers 2016–2026', 'Chapter tests and full mocks with +4/−1 marking, score and weak chapters after every test'],
    cta: 'Your free practice link for students (sign-ups are credited to you)' },
  { topic: 'books', subject: 'NEET PYQ books for your students',
    lead: 'Chapter-wise NEET previous-year question books, ready to share with your students.',
    points: ['Physics, Chemistry and Biology, chapter by chapter', 'Solutions at the end of every chapter, instant PDF', '₹199 per subject, ₹499 for all three, free sample chapters'],
    cta: 'Book page (share it with your students)' },
  { topic: 'home', subject: 'Free All-India NEET Mock every Sunday',
    lead: 'Your students can take a free All-India NEET Mock every Sunday and see their All-India rank.',
    points: ['90 questions, real NEET pattern, timed', '+4/−1 marking, rank and weak chapters', 'A ready weekly test for your batch, with no work for you'],
    cta: 'Your free practice link for students (sign-ups are credited to you)' },
  { topic: 'predictor', subject: 'Which MBBS college can your students get?',
    lead: 'YNeet has a free NEET College Predictor for All-India quota and 10 state quotas.',
    points: ['AIQ, Tamil Nadu, AP, Telangana, Kerala, Karnataka, UP, Maharashtra, Bihar, Rajasthan, Delhi', 'Rank Predictor too', 'Great to share with students and parents after a mock'],
    cta: 'College Predictor link to share' },
  { topic: 'partner', subject: 'Earn 20% by sharing YNeet',
    lead: 'Become a YNeet partner from your ClassCoach account and earn on every institute pack sold through your code.',
    points: ['20% of the first payment, 10% on renewals', 'Buy YNeet logins for your own batch and keep the 20% back', 'Your code, dashboard and earnings in one place'],
    cta: 'Become a YNeet partner' },
  { topic: 'widgets', subject: 'Free NEET widgets for your school or institute website',
    lead: "Add free NEET widgets to your school's or institute's website. Students get useful tools, and your site looks active.",
    points: ['NEET question of the day with answers, NEET countdown, College Predictor, chapter weightage', 'Copy-paste code for any website', 'WordPress site? Install our free plugin: search "Raise Academy Medical Exam Widgets"'],
    cta: 'Get the free widgets', extra: { topic: 'wpplugin', label: 'WordPress plugin' } },
  { topic: 'home', subject: 'Parents now get a weekly WhatsApp report',
    lead: "On YNeet, a student's parent can get a short weekly WhatsApp report: study days, test scores and chapters to work on.",
    points: ['Parents see the progress you are working for', 'A reminder to the parent if the student skips practice for 3 days', 'Free with every YNeet account'],
    cta: 'Your free practice link for students (sign-ups are credited to you)' },
  { topic: 'compare', subject: 'Compare medical colleges side by side',
    lead: 'Help students and parents plan counselling: YNeet Compare Colleges shows medical colleges side by side, free.',
    points: ['Pick the colleges they are considering', 'Fees and details side by side', 'Useful right after NEET results and during counselling'],
    cta: 'Compare Colleges link to share' },
  { topic: 'home', subject: 'Free for Class 6–8 students',
    lead: 'Teach Class 6–8? YNeet is completely free for them.',
    points: ['Chapter tests on their school syllabus', 'Daily science puzzles', 'A weekly Brain Teaser to build the NEET foundation early'],
    cta: 'Your free practice link for students (sign-ups are credited to you)' },
  { topic: 'registration', subject: 'NEET registration guide for your students',
    lead: 'Share the free YNeet NEET registration guide so no student makes a mistake in the form.',
    points: ['Every step of the NEET application form', 'Documents to keep ready', 'Free photo and signature resizer in the right size'],
    cta: 'Registration guide link to share' },
  { topic: 'weightage', subject: 'Study the chapters that score most',
    lead: "YNeet's free NEET chapter-wise weightage map shows which chapters carry the most marks, with a study plan around them.",
    points: ['Chapter weightage from past NEET papers', 'A study plan built around it', "Each chapter's previous-year questions to practise right away"],
    cta: 'Weightage map link to share' },
  { topic: 'career', subject: 'Career test for your Class 10 and 12 students',
    lead: 'Run the ClassCoach career test: aptitude and interests, with a stream and career report for every student.',
    points: ['Verbal, numerical, logical and spatial aptitude + interests (RIASEC)', 'Stream and career report in 9 Indian languages', 'One link for the whole batch, plus a class summary for you'],
    cta: 'Open the career test' },
  { topic: 'partner', subject: 'YNeet logins for your whole batch',
    lead: 'Want your batch on YNeet with you watching their progress? Institute plans start at ₹1,200 per student per year (no GST).',
    points: ['Live progress per student and chapter', 'Weekly progress report for parents', 'Free pilot: 2 Sunday mocks for up to 30 students'],
    cta: 'See the institute plan' },
];

const GO = () => (process.env.YNEET_GO_URL || 'https://raiseacademy-production.up.railway.app/api/go').replace(/\/$/, '');
const goLink = (topic, t, src = 'te') => `${GO()}/${topic}?s=${src}&r=t${t.id}`;

// Week number since Thursday 3 Dec 2026, so email and WhatsApp pick the same item.
const EPOCH = Date.UTC(2026, 11, 3);
const weekIndex = (now = new Date()) => Math.floor((now.getTime() + 330 * 60000 - EPOCH) / (7 * 864e5));
const itemFor = (now = new Date()) => WEEKS[((weekIndex(now) % WEEKS.length) + WEEKS.length) % WEEKS.length];

// This week's Thursday 10:00 India time, as a UTC Date.
function thisWeeksSlot(now = new Date()) {
  const ist = new Date(now.getTime() + 330 * 60000);
  const sinceThu = (ist.getUTCDay() + 3) % 7; // Thu=0
  const thu = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() - sinceThu, 10, 0);
  return new Date(thu - 330 * 60000);
}

const meta = (k) => (db.prepare('SELECT value FROM app_meta WHERE key = ?').get(k) || {}).value || null;
const setMeta = (k, v) => db.prepare('INSERT INTO app_meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(k, v);

function recipients() {
  return db
    .prepare(
      `SELECT id, name, email FROM teachers
       WHERE active = 1 AND email_verified = 1 AND signup_verified = 1 AND blog_emails_opt_out = 0
         AND email LIKE '%@%'`
    )
    .all();
}

function emailText(t, item) {
  const first = String(t.name || '').trim().split(/\s+/)[0] || 'there';
  return `Hi ${first},

${item.lead}

${item.points.map((p) => `• ${p}`).join('\n')}

${item.cta}:
${goLink(item.topic, t)}
${item.extra ? `\n${item.extra.label}:\n${goLink(item.extra.topic, t)}\n` : ''}${item.topic === 'home' ? '\nShare it in your batch WhatsApp group. Students get 7 days free.\n' : ''}
More on YNeet for your students: ${APP()}/yneet

Akbar
ClassCoach & YNeet

---
You get this weekly email because you have a ClassCoach account. Unsubscribe: ${unsubUrl(t.email)}`;
}

async function send(to, subject, text) {
  await bulkMail.send({
    to,
    subject,
    text,
    from: FROM(),
    replyTo: process.env.DRIP_REPLY_TO || 'info@classcoach.in',
    headers: { 'List-Unsubscribe': `<${unsubUrl(to)}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' }
  });
}

let running = false;
async function tick(now = new Date(), { force = false } = {}) {
  if (running || !KEY() || (!live() && !force)) return { skipped: true };
  const slot = thisWeeksSlot(now);
  if (now < slot) return { skipped: 'before Thursday 10am' };
  const week = String(weekIndex(now));
  if (meta(META_KEY) === week) return { skipped: 'already sent this week' };
  if (!bulkMail.canSend()) return { skipped: 'bulk email paused for today' };
  running = true;
  try {
    setMeta(META_KEY, week); // mark first, so a restart mid-way never double-sends
    const item = itemFor(now);
    let sent = 0;
    for (const t of recipients()) {
      if (!bulkMail.canSend()) { console.log('[yneet promo] stopped early: bulk email paused for today'); break; }
      try { await send(t.email, `YNeet for your students: ${item.subject}`, emailText(t, item)); sent += 1; }
      catch (err) {
        console.error(`[yneet promo] ${t.email}: ${err.message}`);
        if (err.code === 'BULK_PAUSED') break;
      }
      await new Promise((r) => setTimeout(r, 600)); // Resend rate limit
    }
    console.log(`[yneet promo] week ${week} "${item.subject}": sent ${sent} email(s)`);
    return { sent, item: item.subject };
  } finally {
    running = false;
  }
}

function startYneetPromo() {
  const run = () => tick().catch((err) => console.error('[yneet promo] failed:', err.message));
  setTimeout(run, 90 * 1000).unref();
  setInterval(run, 30 * 60 * 1000).unref();
}

module.exports = { startYneetPromo, tick, thisWeeksSlot, emailText, itemFor, weekIndex, WEEKS };
