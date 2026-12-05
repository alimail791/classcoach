// Weekly FlyStudies (www.flystudies.com, study abroad) email to ClassCoach teachers —
// every TUESDAY from 10 am India time (Thursday is the YNeet email). Rotates WEEKS.
// Links go through the YNeet backend's /api/go/<topic> (clicks counted). Same unsubscribe
// as the blog roundup (teachers.blog_emails_opt_out). The WhatsApp version is sent by
// WA-bot (src/ccFlyPromo.js) with the same rotation. Runs on the live site only.
const db = require('./db');
const bulkMail = require('./bulkMail');
const { signUnsubscribeToken } = require('./unsubscribe');

const APP = () => process.env.APP_URL || process.env.SITE_ORIGIN || 'https://www.classcoach.in';
const FROM = () => process.env.DRIP_FROM || process.env.SMTP_FROM || process.env.RESEND_FROM || 'Akbar from ClassCoach <info@classcoach.in>';
const KEY = () => process.env.BULK_RESEND_API_KEY || process.env.RESEND_API_KEY || process.env.SMTP_PASS || '';
const META_KEY = 'flystudies_promo_last_week';
const unsubUrl = (email) => `${APP()}/unsubscribe?email=${encodeURIComponent(email)}&token=${signUnsubscribeToken(email)}`;
const live = () => !!process.env.RAILWAY_ENVIRONMENT || process.env.NODE_ENV === 'production';

// Keep in step with WA-bot src/ccFlyPromo.js (same order, same topics). Every claim must be
// true on the live sites. `topic` picks the page; links go through the YNeet backend's
// /api/go/<topic> (clicks counted in the weekly growth summary, sign-ups credited to the teacher).
const WEEKS = [
  { topic: 'fs_app', share: 'Free study-abroad planner for Indian students: courses, full cost in rupees, SOP and visa help.', subject: 'Students asking about studying abroad?',
    lead: 'When a student or parent asks you about studying abroad, share FlyStudies: our free study-abroad platform, from the team behind ClassCoach.',
    points: ['Courses abroad with admit chance and full cost in rupees', 'SOP, documents and visa checked by AI for mistakes', 'A parent view and WhatsApp deadline reminders'],
    cta: 'FlyStudies link to share' },
  { topic: 'fs_consultant', subject: 'Do you guide students for overseas education?',
    lead: 'If you counsel students for studying abroad, FlyStudies gives you your own branded platform, with a free trial.',
    points: ['Your logo, colour and own domain', '10-stage student pipeline, leads and WhatsApp alerts', 'Document and SOP review queue for your team'],
    cta: 'See FlyStudies for consultants' },
  { topic: 'fs_cost', share: 'Which country is cheapest to study abroad? Ranked by real first-year cost in rupees.', subject: 'Cheapest countries to study abroad (in rupees)',
    lead: 'A handy page for students and parents: countries ranked by real first-year cost in rupees.',
    points: ['Tuition plus living costs for the visa', 'Germany, Canada, Ireland, USA, Australia, UK', 'Cheapest course we list in each country'],
    cta: 'Cost list to share' },
  { topic: 'fs_sop', share: 'Free SOP checker for study abroad: finds copy-paste lines and missing parts.', subject: 'A free SOP checker for your students',
    lead: 'Students applying abroad often send copy-paste SOPs. FlyStudies checks them free.',
    points: ['Checks why course, university, country and career', 'Flags generic lines like "since my childhood"', 'Drafts from the student\'s own story, never invented facts'],
    cta: 'SOP checker link to share' },
  { topic: 'fs_compare', share: 'UK vs Canada vs Germany: cost, course length, visa funds and work rights side by side.', subject: 'UK vs Canada vs Germany, side by side',
    lead: 'Country comparison pages to share when students ask "which country is better?".',
    points: ['Typical first-year cost in rupees', 'Course length, IELTS and visa funds', 'Post-study work options compared'],
    cta: 'Comparison pages to share' },
  { topic: 'fs_docs', share: 'The full study-abroad document checklist, and the name mistake that delays visas.', subject: 'Study-abroad document checklist',
    lead: 'The complete list of documents students need to study abroad, plus the name-mismatch mistake that delays visas.',
    points: ['Every document universities and visas ask for', 'Why the name must match the passport everywhere', 'FlyStudies checks uploaded documents for mistakes, free'],
    cta: 'Checklist to share' },
  { topic: 'fs_timeline', share: 'Month-by-month plan to study abroad, from the English test to boarding the flight.', subject: 'The 12-month study-abroad plan',
    lead: 'A month-by-month plan for students going abroad, from the English test to boarding the flight.',
    points: ['When to take IELTS or PTE', 'When to apply, compare offers and arrange funds', 'Visa and pre-departure checklist'],
    cta: 'Plan to share' },
  { topic: 'fs_blog', share: 'A new free study-abroad guide every week: loans, scholarships, visa interviews and more.', subject: 'Weekly study-abroad guides',
    lead: 'FlyStudies publishes a new study-abroad guide every week, written for Indian students and parents.',
    points: ['Education loans and scholarships', 'Visa interview questions', 'Choosing a consultant safely'],
    cta: 'Blog link to share' },
];

// flystudies.com/go/<topic> forwards to the YNeet backend's tracker, so clicks are still counted
// but readers see a FlyStudies link instead of a raw Railway address.
const GO = () => (process.env.FLYSTUDIES_GO_URL || 'https://www.flystudies.com/go').replace(/\/$/, '');
const goLink = (topic, t, src = 'ce') => `${GO()}/${topic}?s=${src}&r=t${t.id}`;

// Week number since Tuesday 8 Dec 2026, so email and WhatsApp pick the same item.
const EPOCH = Date.UTC(2026, 11, 8);
const weekIndex = (now = new Date()) => Math.floor((now.getTime() + 330 * 60000 - EPOCH) / (7 * 864e5));
const itemFor = (now = new Date()) => WEEKS[((weekIndex(now) % WEEKS.length) + WEEKS.length) % WEEKS.length];

// This week's Tuesday 10:00 India time, as a UTC Date.
function thisWeeksSlot(now = new Date()) {
  const ist = new Date(now.getTime() + 330 * 60000);
  const sinceTue = (ist.getUTCDay() + 5) % 7; // Tue=0
  const tue = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() - sinceTue, 10, 0);
  return new Date(tue - 330 * 60000);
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

// "ali" / "ALI" -> "Ali"; mixed case such as "McKenzie" is left as typed.
function firstName(name) {
  const w = String(name || '').trim().split(/\s+/)[0] || '';
  if (!w) return 'there';
  return w === w.toLowerCase() || w === w.toUpperCase() ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : w;
}

function emailText(t, item) {
  const forStudents = item.topic !== 'fs_consultant';
  const share = forStudents && item.share
    ? `

Free for students and parents. Copy this into your batch WhatsApp group:

------
📘 ${item.share}
${goLink(item.topic, t, 'cf')}
------`
    : '';
  return `Hi ${firstName(t.name)},

${item.lead}

${item.points.map((p) => `• ${p}`).join('\n')}

${item.cta}:
${goLink(item.topic, t)}${share}

Akbar
FlyStudies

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
  if (now < slot) return { skipped: 'before Tuesday 10am' };
  const week = String(weekIndex(now));
  if (meta(META_KEY) === week) return { skipped: 'already sent this week' };
  if (!bulkMail.canSend()) return { skipped: 'bulk email paused for today' };
  running = true;
  try {
    setMeta(META_KEY, week); // mark first, so a restart mid-way never double-sends
    const item = itemFor(now);
    let sent = 0;
    for (const t of recipients()) {
      if (!bulkMail.canSend()) { console.log('[flystudies promo] stopped early: bulk email paused for today'); break; }
      try { await send(t.email, `FlyStudies: ${item.subject}`, emailText(t, item)); sent += 1; }
      catch (err) {
        console.error(`[flystudies promo] ${t.email}: ${err.message}`);
        if (err.code === 'BULK_PAUSED') break;
      }
      await new Promise((r) => setTimeout(r, 600)); // Resend rate limit
    }
    console.log(`[flystudies promo] week ${week} "${item.subject}": sent ${sent} email(s)`);
    return { sent, item: item.subject };
  } finally {
    running = false;
  }
}

function startFlystudiesPromo() {
  const run = () => tick().catch((err) => console.error('[flystudies promo] failed:', err.message));
  setTimeout(run, 90 * 1000).unref();
  setInterval(run, 30 * 60 * 1000).unref();
}

module.exports = { startFlystudiesPromo, tick, thisWeeksSlot, emailText, firstName, itemFor, weekIndex, WEEKS };
