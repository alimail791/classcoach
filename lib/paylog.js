// One-line payment log entries, all starting with "[Payment]", so every step of
// a payment can be found in the Railway logs with a single search:
//   logs{service=classcoach "[Payment]"}
// Never log card details, emails or phone numbers here — ids and amounts only.
function fmt(event, fields) {
  const parts = Object.entries(fields || {})
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${k}=${String(v).replace(/\s+/g, '_')}`);
  return `[Payment] ${event}${parts.length ? ' ' + parts.join(' ') : ''}`;
}

// Normal steps (order created, paid, webhook received).
function payLog(event, fields) {
  console.log(fmt(event, fields));
}

// Problems (order failed, bad signature, unknown order) — shows as an error in Railway.
function payError(event, fields) {
  console.error(fmt(event, fields));
}

module.exports = { payLog, payError };
