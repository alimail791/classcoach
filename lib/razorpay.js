const crypto = require('crypto');
const Razorpay = require('razorpay');
const { payLog, payError } = require('./paylog');

function isConfigured() {
  return Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
}

let client = null;
function getClient() {
  if (!isConfigured()) {
    throw new Error('Payments are not configured yet — add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to .env.');
  }
  if (!client) {
    client = new Razorpay({ key_id: process.env.RAZORPAY_KEY_ID, key_secret: process.env.RAZORPAY_KEY_SECRET });
  }
  return client;
}

// amountPaise: the charge in paise (₹1 = 100 paise) — Razorpay always
// works in the smallest currency unit.
// currency defaults to INR; US tutoring passes 'USD' (amount in cents).
async function createOrder({ amountPaise, receipt, notes, currency = 'INR' }) {
  const n = notes || {};
  try {
    const order = await getClient().orders.create({
      amount: amountPaise,
      currency,
      receipt,
      notes
    });
    payLog('order_created', {
      order: order.id,
      amount: `${(order.amount / 100).toFixed(2)}${order.currency}`,
      teacher: n.teacher_id,
      plan: n.plan_id || n.plan,
      product: n.product
    });
    return order;
  } catch (err) {
    payError('order_failed', {
      amount: `${(amountPaise / 100).toFixed(2)}${currency}`,
      teacher: n.teacher_id,
      plan: n.plan_id || n.plan,
      reason: (err && (err.error && err.error.description)) || (err && err.message) || err
    });
    throw err;
  }
}

// Verifies the signature Razorpay's checkout returns to the browser after
// a successful payment (HMAC-SHA256 of "order_id|payment_id" using your
// key secret). This is what stops someone from faking a "success" callback
// without actually having paid.
function verifyPaymentSignature({ orderId, paymentId, signature }) {
  const expected = crypto
    .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
  return expected === signature;
}

// Verifies a Razorpay webhook's signature (separate secret, set when you
// configure the webhook URL in the Razorpay dashboard). This is the
// reliable backstop path — it fires server-to-server even if the
// customer's browser closes right after paying, before the client-side
// callback above would have run.
function verifyWebhookSignature(rawBody, signature) {
  if (!process.env.RAZORPAY_WEBHOOK_SECRET) return false;
  const expected = crypto.createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET).update(rawBody).digest('hex');
  return expected === signature;
}

module.exports = { isConfigured, createOrder, verifyPaymentSignature, verifyWebhookSignature };
