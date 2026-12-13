require('dotenv').config();
const express = require('express');
const session = require('express-session');
const SqliteSessionStore = require('./lib/sessionStore');
const path = require('path');

const authRoutes = require('./routes/auth');
const dashboardRoutes = require('./routes/dashboard');
const testRoutes = require('./routes/tests');
const materialRoutes = require('./routes/materials');
const trackingRoutes = require('./routes/tracking');
const studentRoutes = require('./routes/student');
const parentRoutes = require('./routes/parent');
const adminRoutes = require('./routes/admin');
const paymentRoutes = require('./routes/payments');
const joinRoutes = require('./routes/join');
const reportPublicRoutes = require('./routes/report_public');
const reportsHubRoutes = require('./routes/reports_hub');
const neetBankRoutes = require('./routes/neet_bank');
const internalRoutes = require('./routes/internal');
const liveRoutes = require('./routes/live');
const blogRoutes = require('./routes/blog');
const videoRoutes = require('./routes/videos');
const instituteRoutes = require('./routes/institute');
const careerRoutes = require('./routes/career');
const paperRoutes = require('./routes/papers');
const omrRoutes = require('./routes/omr');
const campusRoutes = require('./routes/campus');
const campusOverviewRoutes = require('./routes/campus_overview');
const adminCampusRoutes = require('./routes/admin_campus');
const campusHiringRoutes = require('./routes/campus_hiring');
const { seedBank } = require('./lib/bank');
const { startInactivityScheduler } = require('./lib/inactivity');
const { trackEnabled, njTiers, genTiers, instTiers } = require('./lib/plans');

const app = express();

// Railway (and most hosts) terminate HTTPS at their own edge, then forward
// requests to this container over plain HTTP internally. Without this,
// req.protocol always reports "http" no matter how the visitor actually
// connected — which silently put http:// links into verification emails,
// password resets, report shares, referral links, and the canonical/OG
// tags on the homepage. This tells Express to trust the X-Forwarded-Proto
// header the proxy sets, so req.protocol reports the real, original scheme.
app.set('trust proxy', 1);

// NEET/JEE category: off unless NEET_JEE_TRACK=1. Views read these as globals.
app.locals.neetJeeEnabled = trackEnabled();
app.locals.njTiers = njTiers();
app.locals.genTiers = genTiers();
app.locals.topupPacks = Object.values(require('./lib/credits').TOPUPS);
app.locals.featureCredits = require('./lib/credits').FEATURE_CREDITS;
app.locals.instTiers = instTiers();
// Android app (routes/app.js): Play Store link for 'Get the app' banners, and
// whether push notifications are configured.
app.locals.playStoreUrl = (process.env.PLAY_STORE_URL || '').trim();
app.locals.pushEnabled = require('./lib/push').isEnabled();
// Product facts for search engines and AI assistants (lib/seoData.js).
const seoData = require('./lib/seoData');
app.locals.productJsonLd = JSON.stringify(seoData.productJsonLd()).replace(/</g, '\\u003c');
app.get('/llms.txt', (req, res) => res.type('text/plain; charset=utf-8').send(seoData.llmsTxt()));
// Public landing pages (see lib/landing_pages.js) — exposed to views so the
// shared public footer can link them all.
const { LANDING_PAGES } = require('./lib/landing_pages');
app.locals.landingPages = LANDING_PAGES;

// Canonical origin for public pages — fixed rather than taken from the
// request, so classcoach.in / Railway domains never become the canonical.
const SITE_ORIGIN = process.env.SITE_ORIGIN || 'https://www.classcoach.in';

// campus.classcoach.in is CampusOne's own site, with its own logins and
// session cookie (lib/campus/accounts.js). It serves the CampusOne pages,
// student links (/cx) and hire-from-us links (/hire); anything else goes to
// the main site. On the main site, CampusOne staff pages move to the campus
// address, while old /cx and /hire links keep working there.
const CAMPUS_ORIGIN = (process.env.CAMPUS_ORIGIN || 'https://campus.classcoach.in').replace(/\/$/, '');
const CAMPUS_PATHS = /^\/(campus|cx|hire)(\/|$)/;
app.use((req, res, next) => {
  const onCampus = /^campus\./i.test(req.hostname);
  if (onCampus) {
    if (req.path === '/') {
      req.url = '/campusone';
      return next();
    }
    if (req.path === '/login' || req.path === '/signup') return res.redirect(302, `/campus${req.path}`);
    if (CAMPUS_PATHS.test(req.path) || /\.[a-z0-9]{2,5}$/i.test(req.path) || req.path === '/robots.txt') return next();
    return res.redirect(302, SITE_ORIGIN + req.originalUrl);
  }
  if (/classcoach\.in$/i.test(req.hostname)) {
    if (req.path === '/campusone') return res.redirect(301, `${CAMPUS_ORIGIN}/`);
    if (/^\/campus(\/|$)/.test(req.path)) return res.redirect(302, CAMPUS_ORIGIN + req.originalUrl);
  }
  next();
});

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Blog posts can be large, so /admin/blog parses its own form body (2 MB limit) in routes/blog.js.
const formParser = express.urlencoded({ extended: true });
app.use((req, res, next) => (req.path.startsWith('/admin/blog') ? next() : formParser(req, res, next)));
// Visitor tracking: a request that brings back the visitor cookie (e.g. the
// page's CSS) marks that visitor as a real browser, not a bot (lib/tracking.js).
app.use(require('./lib/tracking').confirmHuman);
app.use(express.static(path.join(__dirname, 'public')));

app.use(
  session({
    store: new SqliteSessionStore(),
    secret: process.env.SESSION_SECRET || 'classcoach-dev-secret-change-me',
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 1000 * 60 * 60 * 24 * 7 } // 7 days
  })
);

// Google Analytics runs on the public site and the teacher area only. Pages
// for students, parents and tokenised links (reports, join, password reset,
// magic links) are excluded so children's activity and secret URLs are never
// sent to Google.
const NO_ANALYTICS = /^\/(student|parent|r|join|reset-password|report|m|magic|unsubscribe|play|live|c|career-report|embed|cx|hire)(\/|$)/;
app.use((req, res, next) => {
  res.locals.gaId = NO_ANALYTICS.test(req.path) ? '' : 'G-XVCD3VF3BY';
  next();
});

// First-party visitor tracking for Admin → Traffic & signups (lib/tracking.js).
app.use(require('./lib/tracking').middleware);

app.get('/', (req, res) => {
  if (req.session.teacherId) return res.redirect('/dashboard');
  if (req.session.studentId) return res.redirect('/student/dashboard');
  if (req.session.parentStudentId) return res.redirect('/parent/dashboard');
  const canonicalUrl = `${SITE_ORIGIN}/`;
  res.render('home', {
    proof: require('./lib/socialProof').getSocialProof(),
    indexable: true,
    canonicalUrl,
    description:
      'Make tests and question papers from any chapter in 1 minute, auto-grade answers, see each student\'s weak chapters and send parents results on WhatsApp. Free for 7 days.'
  });
});

app.get('/pricing', (req, res) => {
  res.render('pricing', {
    indexable: true,
    canonicalUrl: `${SITE_ORIGIN}/pricing`,
    description: 'ClassCoach pricing: free for 7 days, then from ₹499 for 2 months (about ₹250 a month) for individual teachers, yearly plans, NEET & JEE plans and coaching institute packs. Pay by UPI, card or netbanking.'
  });
});

Object.keys(LANDING_PAGES).forEach((slug) => {
  app.get(`/${slug}`, (req, res) => {
    const page = LANDING_PAGES[slug];
    // "Book a free demo" opens WhatsApp with a message naming the product.
    const salesNumber = String(process.env.SALES_WHATSAPP || process.env.CAREER_COUNSEL_WHATSAPP || '').replace(/\D/g, '');
    const demoLink = salesNumber
      ? `https://wa.me/${salesNumber}?text=${encodeURIComponent(`Hi, I'd like a free demo of the ClassCoach ${page.nav} for my school / institute.`)}`
      : null;
    res.render('landing', {
      page,
      slug,
      seoPages: slug === 'question-paper-generator' ? Object.values(require('./lib/seo_pages').PAGES) : null,
      guides: require('./lib/guides').guidesFor(slug),
      demoLink,
      indexable: true,
      canonicalUrl: `${SITE_ORIGIN}/${slug}`,
      description: page.description
    });
  });
});

// Old slug for the parent-reports page; it sat under the `Disallow: /student`
// robots rule, so it moved. Keep the old address working.
app.get('/student-progress-report', (req, res) => res.redirect(301, '/progress-reports-for-parents'));

app.get('/robots.txt', (req, res) => {
  const base = `${req.protocol}://${req.get('host')}`;
  res.type('text/plain').send(
    [
      'User-agent: *',
      'Allow: /$',
      'Disallow: /dashboard',
      'Disallow: /batches',
      'Disallow: /tests',
      'Disallow: /materials',
      'Disallow: /students',
      'Disallow: /classes',
      'Disallow: /reports',
      'Disallow: /question-bank',
      'Disallow: /settings',
      'Disallow: /admin',
      'Disallow: /live',
      'Disallow: /career',
      'Disallow: /campus$',
      'Disallow: /campus/',
      'Disallow: /cx',
      'Disallow: /hire',
      'Disallow: /papers',
      'Disallow: /c/',
      'Disallow: /play',
      'Disallow: /student',
      'Disallow: /parent',
      'Disallow: /login',
      'Disallow: /signup',
      'Disallow: /forgot-password',
      'Disallow: /reset-password',
      'Disallow: /verify-email',
      'Disallow: /app$',
      'Disallow: /offline',
      'Disallow: /push',
      `Sitemap: ${base}/sitemap.xml`
    ].join('\n')
  );
});

// Every public, indexable URL (sitemap.xml and IndexNow read the same list).
function publicUrls() {
  const base = SITE_ORIGIN;
  const pages = [
    { loc: `${base}/`, freq: 'weekly', pri: '1.0' },
    ...Object.keys(LANDING_PAGES).map((slug) => ({ loc: `${base}/${slug}`, freq: 'monthly', pri: '0.8' })),
    ...['pricing', 'free-tools', 'free-tools/widgets', 'free-question-paper-generator', 'free-omr-sheet-generator', ...require('./routes/freeTools').seoSlugs()].map((slug) => ({
      loc: `${base}/${slug}`,
      freq: 'monthly',
      pri: '0.9'
    })),
    { loc: `${base}/us-tutoring`, freq: 'monthly', pri: '0.8' },
    { loc: `${base}/blog`, freq: 'weekly', pri: '0.7' },
    ...require('./lib/directory').sitemapUrls(),
    ...require('./lib/library').sitemapUrls(base),
    { loc: `${base}/privacy`, freq: 'yearly', pri: '0.3' },
    { loc: `${base}/terms`, freq: 'yearly', pri: '0.3' },
    { loc: `${base}/refund-policy`, freq: 'yearly', pri: '0.3' },
    { loc: `${base}/delete-account`, freq: 'yearly', pri: '0.2' },
    ...blogRoutes.publishedPosts().map((p) => ({ loc: `${base}/blog/${p.slug}`, lastmod: String(p.updated_at || p.published_at).slice(0, 10), pri: '0.7' }))
  ];
  return pages;
}

app.get('/sitemap.xml', (req, res) => {
  res.type('application/xml').send(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
      publicUrls()
        .map((u) => `  <url>\n    <loc>${u.loc}</loc>\n` + (u.lastmod ? `    <lastmod>${u.lastmod}</lastmod>\n` : '') + (u.freq ? `    <changefreq>${u.freq}</changefreq>\n` : '') + `    <priority>${u.pri}</priority>\n  </url>\n`)
        .join('') +
      `</urlset>`
  );
});

const indexNow = require('./lib/indexNow');
app.get(`/${indexNow.KEY}.txt`, (req, res) => res.type('text/plain').send(indexNow.KEY));
setTimeout(() => indexNow.ping(publicUrls().map((u) => u.loc), SITE_ORIGIN), 30 * 1000).unref();
// Scheduled blog posts go live on their date; tell search engines when one does.
function publishScheduledPosts() {
  try {
    if (blogRoutes.publishDue() > 0) indexNow.ping(publicUrls().map((u) => u.loc), SITE_ORIGIN);
  } catch (err) {
    console.error('[blog] scheduled publish failed:', err.message);
  }
}
setTimeout(publishScheduledPosts, 20 * 1000).unref();
// Question paper library: AI writes queued pages in the background and a few
// approved pages go live each day (lib/library.js). Tell search engines when they do.
{
  const library = require('./lib/library');
  library.setOnPublish(() => indexNow.ping(publicUrls().map((u) => u.loc), SITE_ORIGIN));
  library.start();
}
setInterval(publishScheduledPosts, 5 * 60 * 1000).unref();

// One-click unsubscribe (List-Unsubscribe-Post): mail apps POST to the same
// link, with the email and token in the query string.
app.post('/unsubscribe', (req, res) => {
  const email = (req.query.email || '').toLowerCase().trim();
  const { verifyUnsubscribeToken } = require('./lib/unsubscribe');
  if (!verifyUnsubscribeToken(email, req.query.token || '')) return res.status(400).send('Invalid link');
  const db = require('./lib/db');
  db.prepare("UPDATE email_leads SET status = 'unsubscribed' WHERE email = ?").run(email);
  db.prepare('UPDATE teachers SET blog_emails_opt_out = 1 WHERE lower(email) = ?').run(email);
  res.send('Unsubscribed');
});

app.get('/unsubscribe', (req, res) => {
  const email = (req.query.email || '').toLowerCase().trim();
  const token = req.query.token || '';
  const { verifyUnsubscribeToken } = require('./lib/unsubscribe');

  if (!verifyUnsubscribeToken(email, token)) {
    return res.status(400).send('<p>This unsubscribe link is invalid or has expired.</p>');
  }

  const db = require('./lib/db');
  db.prepare("UPDATE email_leads SET status = 'unsubscribed' WHERE email = ?").run(email);
  db.prepare('UPDATE teachers SET blog_emails_opt_out = 1 WHERE lower(email) = ?').run(email);
  res.send(`<!doctype html><html><head><title>Unsubscribed — ClassCoach</title></head><body style="font-family: sans-serif; max-width: 480px; margin: 80px auto; text-align: center;"><h1>You're unsubscribed</h1><p>${email} won't receive any further emails from ClassCoach.</p></body></html>`);
});

app.use('/', require('./routes/app')); // Android app: assetlinks, /app start page, push
app.use('/', authRoutes);
app.use('/', dashboardRoutes);
app.use('/', testRoutes);
app.use('/', materialRoutes);
app.use('/', videoRoutes);
app.use('/', instituteRoutes);
app.use('/', trackingRoutes);
app.use('/', studentRoutes);
app.use('/', parentRoutes);
app.use('/', adminRoutes);
app.use('/', paymentRoutes);
app.use('/', joinRoutes);
app.use('/', reportPublicRoutes);
app.use('/', reportsHubRoutes);
app.use('/', neetBankRoutes);
app.use('/', require('./routes/tutors')); // tutor directory /tutors + Get listed form
app.use('/', require('./routes/us_tutoring')); // US tutoring landing page + free trial booking (/us-tutoring)
app.use('/', require('./routes/widgets')); // website widgets: join button, practice quiz, question of the day
app.use('/', require('./routes/yneet')); // YNeet for your students + YNeet partner program
app.use('/', require('./routes/network')); // Fees via VasulBook + sell tests / find resources on TestMandi
app.use('/', internalRoutes);
app.use('/', require('./routes/instagramReels')); // daily promo Reels (shorts-bot/)
app.use('/', liveRoutes);
app.use('/', blogRoutes);
app.use('/', careerRoutes);
app.use('/', paperRoutes);
app.use('/', omrRoutes);
app.use('/', adminCampusRoutes); // CampusOne in the admin (/admin/campus)
app.use('/', require('./routes/campus_auth')); // CampusOne logins, team and account (/campus/login …)
app.use('/', campusOverviewRoutes); // CampusOne principal view (/campus/overview)
app.use('/', campusRoutes); // CampusOne: campus career readiness (/campus, student pages /cx)
app.use('/', campusHiringRoutes); // CampusOne: companies, Hire from us (/hire), placements, job coach
app.use('/', require('./routes/freeTools'));
app.use('/', require('./routes/library')); // free chapter-wise question papers, MCQs, worksheets (/question-papers)

app.use((req, res) => {
  res.status(404).send('Page not found. <a href="/">Go home</a>');
});

const PORT = process.env.PORT || 3000;
startInactivityScheduler();
require('./lib/trialReminders').startTrialReminderScheduler();
require('./lib/incompleteSignups').startIncompleteSignupAlerts();
require('./lib/emailDrip').startDrip();
require('./lib/announcements').startAnnouncements(); // one-time product announcement emails to teachers
require('./lib/blogRoundup').startBlogRoundup(); // weekly 'new on the blog' email to teachers
require('./lib/yneetPromo').startYneetPromo(); // weekly (Thu 10am) 'YNeet for your students' email to teachers
require('./lib/flystudiesPromo').startFlystudiesPromo(); // weekly (Tue 10am) FlyStudies study-abroad email to teachers
require('./lib/instagramReels').startInstagramReelsJob(); // posts the daily promo Reel (needs IG_ACCESS_TOKEN)

try { require('./lib/creditsMigration').migrateToCredits(); } catch (e) { console.error('Credits migration failed:', e.message); }
try { require('./lib/blogImports').runBlogImports(); } catch (e) { console.error('Blog import failed:', e.message); }
try { require('./lib/campus/accounts').migrateTeacherGroups(); } catch (e) { console.error('[CampusOne] account move failed:', e.message); }
try { require('./lib/blogPostUpdates').runBlogPostUpdates(); } catch (e) { console.error('Blog post update failed:', e.message); }
try { require('./lib/blogImports').addUsTutoringLinks(); } catch (e) { console.error('Blog link update failed:', e.message); }

try { const n = seedBank(); if (n) console.log(`Loaded ${n} NEET bank questions`); } catch (e) { console.error('NEET bank load failed:', e.message); }

app.listen(PORT, () => {
  console.log(`ClassCoach running at http://localhost:${PORT}`);
});

try { require('./lib/crm').start(); } catch (e) { console.error('CRM sync start failed:', e.message); }
