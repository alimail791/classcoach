// CampusOne staff login (lib/campus/accounts.js). Sessions live on
// campus.classcoach.in, separate from ClassCoach teacher sessions.
const A = require('./accounts');

const IS_CAMPUS_HOST = (req) => /^campus\./i.test(req.hostname || '');

function noCache(res) {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
}

// Loads the signed-in campus account. Sets req.campus = { account, college }
// and req.teacher = the account's internal row, which the group code uses.
function requireCampus(req, res, next) {
  noCache(res);
  const login = `/campus/login?next=${encodeURIComponent(req.originalUrl)}`;
  // Staff pages live on campus.classcoach.in (own session). Send other hosts there,
  // except locally and on Railway's own address, where everything shares one host.
  if (!IS_CAMPUS_HOST(req) && /classcoach\.in$/i.test(req.hostname || '')) return res.redirect(302, `${A.CAMPUS_ORIGIN}${req.originalUrl}`);
  const account = req.session.campusAccountId ? A.getAccount(req.session.campusAccountId) : null;
  if (!account || !account.active) {
    req.session.campusAccountId = null;
    return res.redirect(login);
  }
  const teacher = A.linkedTeacher(account);
  if (!teacher) return res.redirect(login);
  req.campus = { account, college: A.getCollege(account.college_id) };
  req.teacher = teacher;
  res.locals.campus = req.campus;
  next();
}

function requirePrincipal(req, res, next) {
  requireCampus(req, res, () => {
    if (req.campus.account.role !== 'principal') return res.status(403).send('Only the principal can do this.');
    next();
  });
}

module.exports = { requireCampus, requirePrincipal, IS_CAMPUS_HOST };
