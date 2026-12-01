// US tutoring landing page (/us-tutoring) — live 1-on-1 online tutoring for
// US students. The "Book a free class" form saves a request and emails it to
// ADMIN_NOTIFY_EMAIL (falls back to info@classcoach.in); the parent gets a
// confirmation email. Requests are listed in the admin dashboard.
const express = require('express');
const db = require('../lib/db');
const mailer = require('../lib/mailer');
const stripe = require('../lib/stripe');

const router = express.Router();
const SITE_ORIGIN = process.env.SITE_ORIGIN || 'https://www.classcoach.in';
const NOTIFY_TO = () => (process.env.ADMIN_NOTIFY_EMAIL || 'info@classcoach.in').trim();

db.exec(`
CREATE TABLE IF NOT EXISTS us_tutoring_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  parent_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  grade TEXT NOT NULL DEFAULT '',
  subject TEXT NOT NULL DEFAULT '',
  timezone TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'new',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
)`);

db.exec(`
CREATE TABLE IF NOT EXISTS us_tutoring_payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  stripe_session_id TEXT UNIQUE,
  stripe_subscription_id TEXT,
  email TEXT NOT NULL DEFAULT '',
  student_name TEXT NOT NULL DEFAULT '',
  plan TEXT NOT NULL DEFAULT '',
  amount_cents INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
)`);

// Monthly plans (USD). Change prices here; the landing page shows the same numbers.
const PLANS = {
  starter: { id: 'starter', name: 'Starter', classes: '4 classes a month (1 per week)', cents: 13900 },
  steady: { id: 'steady', name: 'Steady', classes: '8 classes a month (2 per week)', cents: 24900 },
  intensive: { id: 'intensive', name: 'Intensive', classes: '12 classes a month (3 per week)', cents: 33900 }
};

const TIMEZONES = ['Eastern', 'Central', 'Mountain', 'Pacific', 'Alaska', 'Hawaii', 'Other'];

// Simple per-IP limit so the public form can't be used to spam emails.
const recent = new Map();
function tooMany(ip) {
  const now = Date.now();
  const list = (recent.get(ip) || []).filter((t) => now - t < 60 * 60 * 1000);
  list.push(now);
  recent.set(ip, list);
  if (recent.size > 5000) recent.clear();
  return list.length > 5;
}

const clean = (v, max) => String(v || '').replace(/[\r\n]+/g, ' ').trim().slice(0, max);

router.get('/us-tutoring', (req, res) => {
  res.render('us_tutoring', {
    title: 'Online Tutoring for US Students — Math, SAT/ACT & AP | ClassCoach Tutors',
    description:
      'Live 1-on-1 online tutoring for US students in Grades 3–12: Math, SAT/ACT prep and AP Physics, Chemistry and Biology. Weekly progress reports. Free 30-minute trial class, from $28 a class.',
    indexable: true,
    canonicalUrl: `${SITE_ORIGIN}/us-tutoring`,
    booked: req.query.booked === '1',
    error: req.query.error || '',
    timezones: TIMEZONES
  });
});

router.post('/us-tutoring/book', async (req, res, next) => {
  try {
    if (req.body.website) return res.redirect('/us-tutoring?booked=1#book'); // honeypot: bots fill it
    const parentName = clean(req.body.parent_name, 80);
    const email = clean(req.body.email, 120).toLowerCase();
    const phone = clean(req.body.phone, 30);
    const grade = clean(req.body.grade, 40);
    const subject = clean(req.body.subject, 80);
    const timezone = TIMEZONES.includes(req.body.timezone) ? req.body.timezone : '';

    if (!parentName || !mailer.looksLikeEmail(email) || !grade || !subject) {
      return res.redirect(`/us-tutoring?error=${encodeURIComponent('Please fill in your name, a valid email, grade and subject.')}#book`);
    }
    if (tooMany(req.ip)) {
      return res.redirect(`/us-tutoring?error=${encodeURIComponent('Too many requests. Please email info@classcoach.in instead.')}#book`);
    }

    db.prepare(
      'INSERT INTO us_tutoring_requests (parent_name, email, phone, grade, subject, timezone) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(parentName, email, phone, grade, subject, timezone);

    if (mailer.isConfigured()) {
      const adminText = [
        'New free trial class request (US tutoring):',
        '',
        `Parent: ${parentName}`,
        `Email: ${email}`,
        `Phone: ${phone || '-'}`,
        `Grade: ${grade}`,
        `Subject: ${subject}`,
        `Time zone: ${timezone || '-'}`,
        '',
        'Reply within 24 hours to confirm a tutor and time.'
      ].join('\n');
      const parentText = [
        `Hi ${parentName},`,
        '',
        `Thanks for booking a free 30-minute trial class for ${subject} (${grade}).`,
        'We will match a tutor and email you a confirmed time within 24 hours.',
        '',
        'Questions? Just reply to this email or write to info@classcoach.in.',
        '',
        'ClassCoach Tutors',
        `${SITE_ORIGIN}/us-tutoring`
      ].join('\n');
      await Promise.allSettled([
        mailer.sendPlainEmail({ to: NOTIFY_TO(), subject: `US trial class request: ${parentName} — ${subject}, ${grade}`, text: adminText }),
        mailer.sendPlainEmail({ to: email, subject: 'Your free trial class request — ClassCoach Tutors', text: parentText })
      ]).then((rs) => rs.forEach((r) => r.status === 'rejected' && console.error('[us-tutoring] email failed:', r.reason && r.reason.message)));
    }

    res.redirect('/us-tutoring?booked=1#book');
  } catch (e) {
    next(e);
  }
});

// ---- Payments (Stripe Checkout, monthly subscription) ----
// After the free trial, send the parent: https://www.classcoach.in/us-tutoring/pay?plan=steady

router.get('/us-tutoring/pay', (req, res) => {
  res.render('us_tutoring_pay', {
    title: 'Start your monthly plan | ClassCoach Tutors',
    indexable: false,
    plans: Object.values(PLANS),
    selected: PLANS[req.query.plan] ? req.query.plan : 'steady',
    email: clean(req.query.email, 120),
    paid: false,
    error: req.query.error || '',
    enabled: stripe.isConfigured()
  });
});

router.post('/us-tutoring/checkout', async (req, res, next) => {
  try {
    const plan = PLANS[req.body.plan];
    const email = clean(req.body.email, 120).toLowerCase();
    const studentName = clean(req.body.student_name, 80);
    if (!stripe.isConfigured()) return res.redirect('/us-tutoring/pay');
    if (!plan || !mailer.looksLikeEmail(email) || !studentName) {
      return res.redirect(`/us-tutoring/pay?plan=${encodeURIComponent(req.body.plan || '')}&error=${encodeURIComponent('Please choose a plan and enter your email and your child’s name.')}`);
    }
    const session = await stripe.api('POST', '/checkout/sessions', {
      mode: 'subscription',
      customer_email: email,
      billing_address_collection: 'required', // name + address are required for international payments
      allow_promotion_codes: 'true', // e.g. a FOUNDING20 code made in the Stripe dashboard
      line_items: {
        0: {
          quantity: 1,
          price_data: {
            currency: 'usd',
            unit_amount: plan.cents,
            recurring: { interval: 'month' },
            product_data: { name: `ClassCoach Tutors — ${plan.name}`, description: plan.classes }
          }
        }
      },
      metadata: { plan: plan.id, student_name: studentName },
      subscription_data: { metadata: { plan: plan.id, student_name: studentName }, description: `Online tutoring — ${plan.classes}` },
      success_url: `${SITE_ORIGIN}/us-tutoring/paid`,
      cancel_url: `${SITE_ORIGIN}/us-tutoring/pay?plan=${plan.id}`
    });
    res.redirect(303, session.url);
  } catch (e) {
    console.error('[us-tutoring] checkout failed:', e.message);
    res.redirect(`/us-tutoring/pay?error=${encodeURIComponent('Payment could not start. Please try again or email info@classcoach.in.')}`);
  }
});

router.get('/us-tutoring/paid', (req, res) => {
  res.render('us_tutoring_pay', {
    title: 'Payment received | ClassCoach Tutors',
    indexable: false,
    plans: Object.values(PLANS),
    selected: 'steady',
    email: '',
    paid: true,
    error: '',
    enabled: true
  });
});

// Stripe webhook: add https://www.classcoach.in/us-tutoring/stripe-webhook in the
// Stripe dashboard with events checkout.session.completed and
// customer.subscription.deleted, then put its signing secret in STRIPE_WEBHOOK_SECRET.
router.post('/us-tutoring/stripe-webhook', express.raw({ type: 'application/json', limit: '1mb' }), (req, res) => {
  const event = stripe.verifyWebhook(req.body.toString('utf8'), req.get('stripe-signature'));
  if (!event) return res.status(400).send('Bad signature');
  try {
    const o = event.data && event.data.object;
    if (event.type === 'checkout.session.completed' && o) {
      const plan = PLANS[(o.metadata || {}).plan];
      const email = (o.customer_details && o.customer_details.email) || o.customer_email || '';
      const studentName = (o.metadata || {}).student_name || '';
      const r = db
        .prepare(
          'INSERT OR IGNORE INTO us_tutoring_payments (stripe_session_id, stripe_subscription_id, email, student_name, plan, amount_cents) VALUES (?, ?, ?, ?, ?, ?)'
        )
        .run(o.id, o.subscription || '', email, studentName, plan ? plan.id : '', o.amount_total || 0);
      if (r.changes && mailer.isConfigured()) {
        mailer
          .sendPlainEmail({
            to: NOTIFY_TO(),
            subject: `New US tutoring subscription: ${studentName} — ${plan ? plan.name : 'plan'} ($${((o.amount_total || 0) / 100).toFixed(2)})`,
            text: `Parent email: ${email}\nStudent: ${studentName}\nPlan: ${plan ? plan.name + ' — ' + plan.classes : '-'}\nFirst payment: $${((o.amount_total || 0) / 100).toFixed(2)}\n\nSchedule their classes and send the tutor's Zoom link.`
          })
          .catch((e) => console.error('[us-tutoring] payment email failed:', e.message));
      }
    } else if (event.type === 'customer.subscription.deleted' && o) {
      db.prepare("UPDATE us_tutoring_payments SET status = 'cancelled' WHERE stripe_subscription_id = ?").run(o.id);
    }
  } catch (e) {
    console.error('[us-tutoring] webhook handling failed:', e.message);
  }
  res.json({ received: true });
});

function recentPayments(limit = 50) {
  return db.prepare('SELECT * FROM us_tutoring_payments ORDER BY id DESC LIMIT ?').all(limit);
}

function recentRequests(limit = 50) {
  return db.prepare('SELECT * FROM us_tutoring_requests ORDER BY id DESC LIMIT ?').all(limit);
}

module.exports = router;
module.exports.recentRequests = recentRequests;
module.exports.recentPayments = recentPayments;
