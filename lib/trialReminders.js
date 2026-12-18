// Free-trial reminders (Dec 2026, when the teacher trial became 7 days and the
// institute trial 14 days): an email, a push and a dashboard notification
// 2 days and 1 day before the trial ends. "Days" are India calendar days, so a
// trial ending on Saturday gets its reminders on Thursday and Friday.
// WhatsApp reminders for the same days come from WA-bot (/internal/trials-ending).
// Each reminder goes out once per teacher, trial end date and stage
// (trial_reminders table).
const db = require('./db');
const mailer = require('./mailer');
const { notify } = require('./notifications');

const IST_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const APP = () => (process.env.APP_URL || process.env.SITE_ORIGIN || 'https://www.classcoach.in').replace(/\/$/, '');

db.exec(`CREATE TABLE IF NOT EXISTS trial_reminders (
  teacher_id INTEGER NOT NULL,
  expires_at TEXT NOT NULL,
  stage TEXT NOT NULL,
  sent_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (teacher_id, expires_at, stage)
)`);

const istDate = (d) => new Date(new Date(d).getTime() + IST_MS).toISOString().slice(0, 10);
/** Whole India calendar days from now until `d` (0 = today, 1 = tomorrow). */
const istDaysLeft = (d, now = Date.now()) => Math.round((Date.parse(istDate(d)) - Date.parse(istDate(now))) / DAY_MS);

/**
 * Teachers on the free trial and institute owners on the institute trial whose
 * trial ends 1 or 2 India days from now, with `left` and `institute` set.
 */
function endingTrials(now = Date.now()) {
  const rows = db
    .prepare(
      `SELECT t.id, t.name, t.email, t.phone, t.plan, t.plan_expires_at, t.institute_id, t.institute_role, i.name AS institute_name
       FROM teachers t LEFT JOIN institutes i ON i.id = t.institute_id
       WHERE t.active = 1 AND t.plan_expires_at IS NOT NULL
         AND t.plan_expires_at > ? AND t.plan_expires_at <= ?
         AND ((t.plan = 'trial' AND t.institute_id IS NULL) OR (t.plan = 'inst_trial' AND t.institute_role = 'owner'))`
    )
    .all(new Date(now).toISOString(), new Date(now + 3 * DAY_MS).toISOString());
  return rows
    .map((t) => ({ ...t, left: istDaysLeft(t.plan_expires_at, now), institute: t.plan === 'inst_trial' }))
    .filter((t) => t.left === 1 || t.left === 2);
}

function claim(t, stage) {
  return db.prepare('INSERT OR IGNORE INTO trial_reminders (teacher_id, expires_at, stage) VALUES (?, ?, ?)').run(t.id, t.plan_expires_at, stage).changes > 0;
}

function messageFor(t) {
  const when = t.left === 1 ? 'tomorrow' : 'in 2 days';
  const first = String(t.name || 'there').split(' ')[0];
  if (t.institute) {
    const url = `${APP()}/institute`;
    return {
      subject: `Your ClassCoach institute trial ends ${when}`,
      short: `Your free institute trial ends ${when}. Choose a plan to keep every teacher and batch going.`,
      text: `Hi ${first},\n\nThe free ClassCoach trial for ${t.institute_name || 'your institute'} ends ${when}.\n\nTo keep your teachers making tests, grading and sending parent reports, choose an institute plan: from ₹1,999 a month for 10 teachers and 200 students, or a yearly plan at a lower price.\n\nChoose a plan: ${url}\n\nYour batches, tests and student results stay saved. Questions? Just reply to this email.\n\n— Akbar, ClassCoach`,
      url
    };
  }
  const url = `${APP()}/upgrade`;
  return {
    subject: `Your ClassCoach free trial ends ${when}`,
    short: `Your free trial ends ${when}. Choose a plan to keep AI tests and new students.`,
    text: `Hi ${first},\n\nYour ClassCoach free trial ends ${when}.\n\nKeep making AI tests, auto-grading and sending parent reports: plans start at ₹499 for 2 months for up to 20 students, or ₹2,499 for a full year.\n\nChoose a plan: ${url}\n\nYour classes, tests and student results stay saved. Can't pay right now? Refer 2 teachers who buy a plan and get 2 months free.\n\n— Akbar, ClassCoach`,
    url
  };
}

async function sendTrialReminders(now = Date.now()) {
  let sent = 0;
  for (const t of endingTrials(now)) {
    const stage = `d${t.left}`;
    if (!claim(t, stage)) continue;
    const m = messageFor(t);
    try {
      notify('teacher', t.id, m.short, 'ClassCoach');
      require('./push').sendToTeacherLater(t.id, { title: m.subject, body: m.short, url: m.url, tag: 'trial-ending' });
      if (mailer.isConfigured() && t.email) await mailer.sendPlainEmail({ to: t.email, subject: m.subject, text: m.text });
      sent += 1;
    } catch (err) {
      console.error(`Trial reminder failed for teacher ${t.id}:`, err.message);
    }
  }
  if (sent) console.log(`Trial reminders: ${sent} sent.`);
  return sent;
}

// Every hour; a reminder only goes out once 10 AM IST has passed that day, so
// nobody gets one in the middle of the night.
function startTrialReminderScheduler() {
  const run = () => {
    const istHour = new Date(Date.now() + IST_MS).getUTCHours();
    if (istHour < 10 || istHour >= 21) return;
    sendTrialReminders().catch((err) => console.error('Trial reminder job failed:', err.message));
  };
  setTimeout(run, 90 * 1000).unref();
  setInterval(run, 60 * 60 * 1000).unref();
}

module.exports = { sendTrialReminders, startTrialReminderScheduler, endingTrials, istDaysLeft };
