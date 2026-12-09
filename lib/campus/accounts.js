// CampusOne accounts, separate from ClassCoach teacher accounts.
//
//   campus_colleges   one row per college (name, city, monthly AI credits)
//   campus_accounts   people who log in at campus.classcoach.in: the principal
//                     (or placement head) who created the college, and staff
//                     they add. Own email + password; the same email may also
//                     have a ClassCoach teacher account, they never mix.
//
// Each campus account is linked to an internal row in `teachers`
// (account_kind = 'campus', email at the reserved .invalid domain, so no
// ClassCoach email can ever reach it). All the CampusOne group, hiring and AI
// code keeps working with that row as `req.teacher`; it is never shown in
// ClassCoach and can't log in there.
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const db = require('../db');

db.exec(`
CREATE TABLE IF NOT EXISTS campus_colleges (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  city TEXT NOT NULL DEFAULT '',
  ai_limit_monthly INTEGER NOT NULL DEFAULT 500,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS campus_accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  college_id INTEGER NOT NULL REFERENCES campus_colleges(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  phone TEXT NOT NULL DEFAULT '',
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'staff',       -- principal | staff
  title TEXT NOT NULL DEFAULT '',           -- e.g. "Placement officer, Commerce"
  teacher_id INTEGER UNIQUE REFERENCES teachers(id) ON DELETE SET NULL,
  active INTEGER NOT NULL DEFAULT 1,
  reset_token_hash TEXT,
  reset_expires TEXT,
  migrated_from_teacher_id INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_login_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_campus_accounts_college ON campus_accounts(college_id);
`);
const cols = db.prepare('PRAGMA table_info(teachers)').all().map((c) => c.name);
if (!cols.includes('account_kind')) db.exec("ALTER TABLE teachers ADD COLUMN account_kind TEXT NOT NULL DEFAULT 'teacher'");
if (!cols.includes('campus_college_id')) db.exec('ALTER TABLE teachers ADD COLUMN campus_college_id INTEGER');
if (!cols.includes('campus_role')) db.exec('ALTER TABLE teachers ADD COLUMN campus_role TEXT');

const CAMPUS_ORIGIN = (process.env.CAMPUS_ORIGIN || 'https://campus.classcoach.in').replace(/\/$/, '');
const RESET_TTL_MS = 3 * 24 * 60 * 60 * 1000;
const hashToken = (t) => crypto.createHash('sha256').update(String(t)).digest('hex');
const isEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(s || ''));
const clean = (s, n) => String(s || '').trim().slice(0, n);

const getAccount = (id) => db.prepare('SELECT * FROM campus_accounts WHERE id = ?').get(id);
const byEmail = (email) => db.prepare('SELECT * FROM campus_accounts WHERE email = ?').get(String(email || '').trim().toLowerCase());
const getCollege = (id) => db.prepare('SELECT * FROM campus_colleges WHERE id = ?').get(id);

// The internal teachers row behind a campus account.
function linkedTeacher(account) {
  return account && account.teacher_id ? db.prepare('SELECT * FROM teachers WHERE id = ?').get(account.teacher_id) : null;
}

function makeLinkedTeacher({ name, collegeId, role, aiLimit, plan = 'campus' }) {
  const placeholder = `campus-${Date.now()}-${crypto.randomBytes(3).toString('hex')}@campus-accounts.invalid`;
  const id = db
    .prepare(
      `INSERT INTO teachers (name, email, password_hash, active, plan, max_students, ai_limit_monthly, email_verified, signup_verified, account_kind, campus_college_id, campus_role)
       VALUES (?, ?, ?, 1, ?, 100000, ?, 1, 1, 'campus', ?, ?)`
    )
    .run(name, placeholder, bcrypt.hashSync(crypto.randomBytes(24).toString('hex'), 8), plan, aiLimit, collegeId, role).lastInsertRowid;
  return Number(id);
}

// New account in a college. password: plain text, or null to send a set-password link.
function createAccount({ collegeId, name, email, phone, role, title, password, passwordHash }) {
  email = String(email || '').trim().toLowerCase();
  if (!isEmail(email)) throw new Error('Enter a valid email address.');
  if (byEmail(email)) throw new Error('A CampusOne account with this email already exists.');
  const college = getCollege(collegeId);
  const teacherId = makeLinkedTeacher({ name: clean(name, 100), collegeId, role, aiLimit: college.ai_limit_monthly });
  const hash = passwordHash || bcrypt.hashSync(password || crypto.randomBytes(24).toString('hex'), 10);
  const id = db
    .prepare('INSERT INTO campus_accounts (college_id, name, email, phone, password_hash, role, title, teacher_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(collegeId, clean(name, 100), email, clean(phone, 20), hash, role, clean(title, 80), teacherId).lastInsertRowid;
  return getAccount(Number(id));
}

function createCollege({ name, city }) {
  const id = db.prepare('INSERT INTO campus_colleges (name, city) VALUES (?, ?)').run(clean(name, 140), clean(city, 60)).lastInsertRowid;
  return getCollege(Number(id));
}

function checkPassword(account, password) {
  return !!(account && account.active && bcrypt.compareSync(String(password || ''), account.password_hash));
}

function setPassword(accountId, password) {
  db.prepare('UPDATE campus_accounts SET password_hash = ?, reset_token_hash = NULL, reset_expires = NULL WHERE id = ?').run(bcrypt.hashSync(password, 10), accountId);
}

// Set-password link (new staff, forgotten password). Returns the full URL.
function issueResetLink(accountId) {
  const token = crypto.randomBytes(24).toString('base64url');
  db.prepare('UPDATE campus_accounts SET reset_token_hash = ?, reset_expires = ? WHERE id = ?').run(hashToken(token), new Date(Date.now() + RESET_TTL_MS).toISOString(), accountId);
  return `${CAMPUS_ORIGIN}/campus/reset/${token}`;
}
function accountForReset(token) {
  const a = db.prepare('SELECT * FROM campus_accounts WHERE reset_token_hash = ?').get(hashToken(token));
  if (!a || !a.reset_expires || new Date(a.reset_expires) < new Date()) return null;
  return a;
}

const staffOf = (collegeId) => db.prepare('SELECT * FROM campus_accounts WHERE college_id = ? ORDER BY role DESC, name COLLATE NOCASE').all(collegeId);

function setActive(accountId, active) {
  db.prepare('UPDATE campus_accounts SET active = ? WHERE id = ?').run(active ? 1 : 0, accountId);
}

// Internal teacher ids whose groups this campus user may see: the principal
// sees the whole college, staff see their own.
function visibleTeacherIds(teacher) {
  if (teacher.account_kind === 'campus' && teacher.campus_role === 'principal' && teacher.campus_college_id) {
    return db.prepare("SELECT id FROM teachers WHERE account_kind = 'campus' AND campus_college_id = ?").all(teacher.campus_college_id).map((r) => r.id);
  }
  return [teacher.id];
}

// ---- One-time move of CampusOne groups made from ClassCoach teacher accounts.
// Teachers of one ClassCoach institute become one college (the institute owner
// is the principal); a teacher on their own becomes a one-person college.
// Each gets a campus account with the same email and password, and their
// groups move to it. Their ClassCoach account is untouched otherwise.
function migrateTeacherGroups() {
  const done = db.prepare("SELECT value FROM app_meta WHERE key = 'campus_accounts_migrated'").get();
  if (done) return 0;
  const owners = db
    .prepare("SELECT DISTINCT t.* FROM teachers t JOIN campus_cohorts c ON c.teacher_id = t.id WHERE t.account_kind = 'teacher'")
    .all();
  let moved = 0;
  const colleges = {}; // institute id or 't<id>' -> college
  const tx = db.transaction ? db.transaction.bind(db) : (fn) => fn;
  const run = () => {
    owners.forEach((t) => {
      const key = t.institute_id ? `i${t.institute_id}` : `t${t.id}`;
      if (!colleges[key]) {
        const inst = t.institute_id ? db.prepare('SELECT * FROM institutes WHERE id = ?').get(t.institute_id) : null;
        colleges[key] = createCollege({ name: (inst && inst.name) || t.dir_display_name || `${t.name}'s college`, city: t.dir_city || '' });
      }
      const college = colleges[key];
      const role = !t.institute_id || t.institute_role === 'owner' ? 'principal' : 'staff';
      let account = byEmail(t.email);
      if (!account) {
        account = createAccount({ collegeId: college.id, name: t.name, email: t.email, phone: t.phone, role, passwordHash: t.password_hash });
        db.prepare('UPDATE campus_accounts SET migrated_from_teacher_id = ? WHERE id = ?').run(t.id, account.id);
        // Keep their AI allowance at least what they had.
        db.prepare('UPDATE teachers SET ai_limit_monthly = MAX(ai_limit_monthly, ?) WHERE id = ?').run(t.ai_limit_monthly || 0, account.teacher_id);
      }
      moved += Number(db.prepare('UPDATE campus_cohorts SET teacher_id = ? WHERE teacher_id = ?').run(account.teacher_id, t.id).changes || 0);
    });
    // A college whose principal wasn't among the owners: promote its first account.
    Object.values(colleges).forEach((c) => {
      const has = db.prepare("SELECT 1 FROM campus_accounts WHERE college_id = ? AND role = 'principal'").get(c.id);
      if (!has) {
        const first = db.prepare('SELECT * FROM campus_accounts WHERE college_id = ? ORDER BY id LIMIT 1').get(c.id);
        if (first) {
          db.prepare("UPDATE campus_accounts SET role = 'principal' WHERE id = ?").run(first.id);
          db.prepare("UPDATE teachers SET campus_role = 'principal' WHERE id = ?").run(first.teacher_id);
        }
      }
    });
    db.prepare("INSERT INTO app_meta (key, value) VALUES ('campus_accounts_migrated', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(new Date().toISOString());
  };
  tx(run)();
  if (owners.length) console.log(`[CampusOne] moved ${moved} group(s) from ${owners.length} ClassCoach account(s) to CampusOne logins`);
  return moved;
}

module.exports = {
  CAMPUS_ORIGIN,
  isEmail,
  getAccount,
  byEmail,
  getCollege,
  linkedTeacher,
  createAccount,
  createCollege,
  checkPassword,
  setPassword,
  issueResetLink,
  accountForReset,
  staffOf,
  setActive,
  visibleTeacherIds,
  migrateTeacherGroups
};
