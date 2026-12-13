// ClassCoach → Raise CRM: teachers and institute owners (product "classcoach") and
// CampusOne college staff (product "campusone"). Read-only. See lib/crmSync.js.
const db = require('./db');
const { PLANS } = require('./plans');
const { createCrmSync } = require('./crmSync');

function teacherStatus(t, now) {
  const exp = t.plan_expires_at ? new Date(String(t.plan_expires_at).replace(' ', 'T') + (String(t.plan_expires_at).includes('Z') ? '' : 'Z')) : null;
  if (t.plan === 'free') return t.has_purchased ? 'expired' : 'lead';
  if (exp && !isNaN(exp) && exp <= now) return 'expired';
  if (t.plan === 'trial' || t.plan === 'inst_trial') return 'trial';
  return 'paid';
}

function hasTable(name) {
  return !!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name);
}

async function collect() {
  const now = new Date();
  const out = [];
  const teachers = db.prepare(`
    SELECT t.id, t.name, t.email, t.phone, t.plan, t.plan_expires_at, t.has_purchased, t.active,
           t.last_active_at, t.institute_role, t.dir_city, t.exam_track, i.name AS institute_name
    FROM teachers t LEFT JOIN institutes i ON i.id = t.institute_id`).all();
  for (const t of teachers) {
    out.push({
      phone: t.phone,
      name: t.name,
      email: t.email,
      city: t.dir_city || null,
      role: t.institute_role === 'owner' ? 'institute' : 'teacher',
      product: 'classcoach',
      status: t.active ? teacherStatus(t, now) : 'churned', // switched off by admin
      plan: t.plan,
      amount_inr: PLANS[t.plan] ? PLANS[t.plan].price || null : null,
      expires_at: t.plan_expires_at,
      last_active_at: t.last_active_at,
      segment: t.exam_track || null,
      external_id: `teacher-${t.id}`
    });
  }
  if (hasTable('campus_accounts')) {
    const staff = db.prepare(`
      SELECT a.id, a.name, a.email, a.phone, a.role, a.active, a.last_login_at, c.name AS college, c.city
      FROM campus_accounts a JOIN campus_colleges c ON c.id = a.college_id`).all();
    for (const a of staff) {
      out.push({
        phone: a.phone,
        name: a.name,
        email: a.email,
        city: a.city || null,
        role: a.role === 'principal' ? 'college-principal' : 'college-staff',
        product: 'campusone',
        status: a.active ? 'lead' : 'churned',
        last_active_at: a.last_login_at,
        segment: a.college ? String(a.college).slice(0, 60) : null,
        external_id: `campus-${a.id}`
      });
    }
  }
  return out;
}

module.exports = createCrmSync({ name: 'classcoach', collect });
