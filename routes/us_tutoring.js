// US tutoring landing page (/us-tutoring) — live 1-on-1 online tutoring for
// US students. The "Book a free class" form saves a request and emails it to
// ADMIN_NOTIFY_EMAIL (falls back to info@classcoach.in); the parent gets a
// confirmation email. Requests are listed in the admin dashboard.
const express = require('express');
const db = require('../lib/db');
const mailer = require('../lib/mailer');
const stripe = require('../lib/stripe');
const razorpay = require('../lib/razorpay');
const { payLog, payError } = require('../lib/paylog');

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
  provider TEXT NOT NULL DEFAULT 'stripe',
  stripe_session_id TEXT UNIQUE,
  stripe_subscription_id TEXT,
  razorpay_order_id TEXT UNIQUE,
  razorpay_payment_id TEXT,
  discount_pct INTEGER NOT NULL DEFAULT 0,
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

// Which checkout the pay page uses: Stripe once STRIPE_SECRET_KEY is set,
// otherwise Razorpay (USD — needs International Payments enabled on the
// Razorpay account), otherwise "email us".
function provider() {
  if (stripe.isConfigured()) return 'stripe';
  if (razorpay.isConfigured() && process.env.US_RAZORPAY_ENABLED !== '0') return 'razorpay';
  return '';
}

// Founding families code for Razorpay checkout (Stripe uses its own promo codes).
// Gives the % off a family's FIRST payment only.
const PROMO_CODE = () => (process.env.US_PROMO_CODE || 'FOUNDING20').trim().toUpperCase();
const PROMO_PCT = () => Math.min(90, Math.max(0, parseInt(process.env.US_PROMO_PCT || '20', 10) || 0));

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
    enabled: Boolean(provider()),
    provider: provider(),
    razorpayKeyId: process.env.RAZORPAY_KEY_ID || ''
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
    enabled: true,
    provider: provider(),
    razorpayKeyId: ''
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
          "INSERT OR IGNORE INTO us_tutoring_payments (provider, stripe_session_id, stripe_subscription_id, email, student_name, plan, amount_cents) VALUES ('stripe', ?, ?, ?, ?, ?, ?)"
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

// ---- Razorpay (USD, one payment per month) ----
router.post('/us-tutoring/razorpay-order', express.json({ limit: '4kb' }), async (req, res) => {
  if (provider() !== 'razorpay') return res.status(400).json({ error: 'Online payment is not available right now. Please email info@classcoach.in.' });
  const plan = PLANS[req.body.plan];
  const email = clean(req.body.email, 120).toLowerCase();
  const studentName = clean(req.body.student_name, 80);
  const code = clean(req.body.code, 30).toUpperCase();
  if (!plan || !mailer.looksLikeEmail(email) || !studentName) {
    return res.status(400).json({ error: 'Please choose a plan and enter your email and your child’s name.' });
  }
  let pct = 0;
  if (code) {
    const paidBefore = db.prepare("SELECT id FROM us_tutoring_payments WHERE email = ? AND status IN ('active','paid')").get(email);
    if (code !== PROMO_CODE() || !PROMO_PCT()) return res.status(400).json({ error: 'That code is not valid.' });
    if (paidBefore) return res.status(400).json({ error: 'That code is for your first month only.' });
    pct = PROMO_PCT();
  }
  const cents = Math.round((plan.cents * (100 - pct)) / 100);
  try {
    const order = await razorpay.createOrder({
      amountPaise: cents, // smallest unit: cents for USD
      currency: 'USD',
      receipt: `ust_${Date.now()}`,
      notes: { product: 'us_tutoring', plan: plan.id, email, student_name: studentName }
    });
    db.prepare(
      "INSERT INTO us_tutoring_payments (provider, razorpay_order_id, email, student_name, plan, amount_cents, discount_pct, status) VALUES ('razorpay', ?, ?, ?, ?, ?, ?, 'created')"
    ).run(order.id, email, studentName, plan.id, cents, pct);
    res.json({ orderId: order.id, amount: order.amount, currency: order.currency, keyId: process.env.RAZORPAY_KEY_ID, planName: `${plan.name} — ${plan.classes}`, email });
  } catch (e) {
    console.error('[us-tutoring] razorpay order failed:', e.message || e);
    res.status(500).json({ error: 'Payment could not start. Please try again or email info@classcoach.in.' });
  }
});

// Marks a Razorpay order paid (client verify or the shared /webhooks/razorpay backstop).
// Returns true if this order belongs to US tutoring.
function finalizeRazorpay(orderId, paymentId, via = 'verify') {
  const row = db.prepare("SELECT * FROM us_tutoring_payments WHERE razorpay_order_id = ? AND provider = 'razorpay'").get(orderId);
  if (!row) return false;
  if (row.status === 'paid') {
    payLog('already_paid', { via, product: 'us_tutoring', order: orderId, payment: paymentId });
    return true;
  }
  db.prepare("UPDATE us_tutoring_payments SET status = 'paid', razorpay_payment_id = ? WHERE id = ?").run(paymentId, row.id);
  payLog('PAID', {
    via,
    product: 'us_tutoring',
    row: row.id,
    plan: row.plan,
    amount: `${(row.amount_cents / 100).toFixed(2)}USD`,
    discount: row.discount_pct ? `${row.discount_pct}%` : undefined,
    order: orderId,
    payment: paymentId
  });
  const plan = PLANS[row.plan];
  if (mailer.isConfigured()) {
    const amount = `$${(row.amount_cents / 100).toFixed(2)}`;
    mailer
      .sendPlainEmail({
        to: NOTIFY_TO(),
        subject: `US tutoring payment: ${row.student_name} — ${plan ? plan.name : row.plan} (${amount})`,
        text: `Parent email: ${row.email}\nStudent: ${row.student_name}\nPlan: ${plan ? plan.name + ' — ' + plan.classes : row.plan}\nPaid: ${amount}${row.discount_pct ? ` (${row.discount_pct}% founding discount)` : ''}\nRazorpay payment: ${paymentId}\n\nThis covers one month. Schedule their classes and send next month's link: ${SITE_ORIGIN}/us-tutoring/pay?plan=${row.plan}&email=${encodeURIComponent(row.email)}`
      })
      .catch((e) => console.error('[us-tutoring] payment email failed:', e.message));
    mailer
      .sendPlainEmail({
        to: row.email,
        subject: 'Payment received — ClassCoach Tutors',
        text: `Hi,\n\nWe received your payment of ${amount} for ${row.student_name}'s ${plan ? plan.name + ' plan (' + plan.classes + ')' : 'plan'}.\nWe will email the class schedule and Zoom link within 24 hours.\n\nQuestions? Reply to this email or write to info@classcoach.in.\n\nClassCoach Tutors`
      })
      .catch((e) => console.error('[us-tutoring] receipt email failed:', e.message));
  }
  return true;
}

router.post('/us-tutoring/razorpay-verify', express.json({ limit: '4kb' }), (req, res) => {
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body || {};
  if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) return res.status(400).json({ error: 'Missing payment details.' });
  if (!razorpay.verifyPaymentSignature({ orderId: razorpay_order_id, paymentId: razorpay_payment_id, signature: razorpay_signature })) {
    payError('verify_bad_signature', { product: 'us_tutoring', order: razorpay_order_id, payment: razorpay_payment_id });
    return res.status(400).json({ error: 'Payment could not be verified. If money was deducted, email info@classcoach.in.' });
  }
  if (!finalizeRazorpay(razorpay_order_id, razorpay_payment_id, 'verify')) {
    payError('verify_order_not_found', { product: 'us_tutoring', order: razorpay_order_id, payment: razorpay_payment_id });
    return res.status(404).json({ error: 'Order not found.' });
  }
  res.json({ success: true });
});

function recentPayments(limit = 50) {
  return db.prepare("SELECT * FROM us_tutoring_payments WHERE status != 'created' ORDER BY id DESC LIMIT ?").all(limit);
}

function recentRequests(limit = 50) {
  return db.prepare('SELECT * FROM us_tutoring_requests ORDER BY id DESC LIMIT ?').all(limit);
}

module.exports = router;
module.exports.recentRequests = recentRequests;
module.exports.recentPayments = recentPayments;
module.exports.finalizeRazorpay = finalizeRazorpay;
