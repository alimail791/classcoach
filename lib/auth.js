const db = require('./db');

// Tells the browser never to cache an authenticated page. Without this,
// clicking the browser's back button after logging out can show a
// stale cached copy of a dashboard instead of properly re-checking the
// session and redirecting to login — a real privacy/security gap on a
// shared or public computer.
function noCache(res) {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.set('Pragma', 'no-cache');
  res.set('Expires', '0');
}

// Records "last seen" for the inactivity reminder, throttled to one write
// per hour per teacher so it isn't a database write on every request.
function touchActivity(teacher) {
  const last = teacher.last_active_at ? new Date(teacher.last_active_at).getTime() : 0;
  if (Date.now() - last < 60 * 60 * 1000) return;
  db.prepare('UPDATE teachers SET last_active_at = ? WHERE id = ?').run(new Date().toISOString(), teacher.id);
}

function requireTeacher(req, res, next) {
  noCache(res);
  if (!req.session.teacherId) {
    if (req.originalUrl.startsWith('/institute')) return res.redirect('/institute/login');
    // CampusOne pages send logged-out visitors back there after login.
    return res.redirect(req.originalUrl.startsWith('/campus') ? '/login?next=/campus' : '/login');
  }
  req.teacher = db.prepare('SELECT * FROM teachers WHERE id = ?').get(req.session.teacherId);
  if (!req.teacher || !req.teacher.active) {
    req.session.teacherId = null;
    return res.redirect('/login');
  }
  // Brand-new signups must enter the emailed OTP before touching anything
  // else. Existing teachers (migrated with signup_verified defaulting to 1)
  // are unaffected, and a later email change in Settings only clears
  // email_verified, not this — so it never re-triggers this hard gate.
  // A newer login elsewhere replaces session_token and ends this session.
  // Old sessions that never carried a token (before this rule) are let through
  // until the teacher next logs in.
  if (req.teacher.session_token && req.session.sessionToken !== req.teacher.session_token) {
    req.session.teacherId = null;
    return res.redirect((req.teacher.institute_id ? '/institute/login' : '/login') + '?moved=1');
  }
  if (!req.teacher.signup_verified) return res.redirect('/verify-otp');
  touchActivity(req.teacher);
  next();
}

// The admin dashboard is a completely separate login from teacher
// accounts — its own password, checked against ADMIN_EMAIL /
// ADMIN_PASSWORD in .env. It is not tied to any teacher record.
function requireAdminSession(req, res, next) {
  noCache(res);
  if (!req.session.isAdminSession) return res.redirect('/admin/login');
  next();
}

function requireStudent(req, res, next) {
  noCache(res);
  if (!req.session.studentId) return res.redirect('/student/login');
  req.student = db.prepare('SELECT * FROM students WHERE id = ?').get(req.session.studentId);
  if (!req.student) {
    req.session.studentId = null;
    return res.redirect('/student/login');
  }
  next();
}

function requireParent(req, res, next) {
  noCache(res);
  if (!req.session.parentStudentId) return res.redirect('/parent/login');
  req.parentStudent = db.prepare('SELECT * FROM students WHERE id = ?').get(req.session.parentStudentId);
  if (!req.parentStudent) {
    req.session.parentStudentId = null;
    return res.redirect('/parent/login');
  }
  next();
}

module.exports = { requireTeacher, requireStudent, requireParent, requireAdminSession };
