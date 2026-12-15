// Free question paper library pages (lib/library.js):
//
//   /question-papers                                   hub
//   /question-papers/class-10                          class
//   /question-papers/class-10/science                  subject (chapter list)
//   /question-papers/class-10/science/<chapter>        chapter question paper
//   /question-papers/class-10/science/<chapter>/set-2  more papers (from teachers)
//   /question-papers/class-10/science/<chapter>/mcq    MCQ bank
//   /question-papers/class-10/science/<chapter>/worksheet
//   /question-papers/hindi-medium/...                  same, in a regional medium
//
// Hubs are only indexable once they have at least one published page, so
// Google never sees an empty list. Plus the admin screens at /admin/library.
const express = require('express');
const QRCode = require('qrcode');
const db = require('../lib/db');
const L = require('../lib/library');
const S = require('../lib/syllabus');
const F = require('../lib/freeTools');
const { requireTeacher, requireAdminSession } = require('../lib/auth');

const router = express.Router();
const SITE_ORIGIN = process.env.SITE_ORIGIN || 'https://www.classcoach.in';

const generatorLink = (cls, subject, topic, language) => {
  const q = new URLSearchParams({ className: String(cls), subject: (S.SUBJECTS[subject] || { name: subject }).name, topics: topic || '' });
  if (language && language !== 'English') q.set('language', language);
  return `/free-question-paper-generator?${q}`;
};

const crumbsLd = (crumbs) =>
  JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: `${SITE_ORIGIN}${c.href}` }))
  }).replace(/</g, '\\u003c');

function mediumWord(medium) {
  return medium && medium !== 'English' ? `${medium} Medium ` : '';
}

// ---- "Use this paper in ClassCoach" ----------------------------------------

function copyToTeacher(teacherId, item) {
  const header = { ...item.content.header, fromLibrary: item.id };
  delete header.language;
  const title = `${L.describe(item).chLabel} · Class ${item.cls} ${(S.SUBJECTS[item.subject] || {}).name || ''}`.slice(0, 200);
  return db
    .prepare('INSERT INTO papers (teacher_id, title, header_json, sections_json, sets, seed) VALUES (?, ?, ?, ?, 1, ?)')
    .run(teacherId, title, JSON.stringify(header), JSON.stringify(item.content.sections), Math.floor(Math.random() * 1e9) + 1).lastInsertRowid;
}

router.get('/question-papers/use/:id', (req, res) => {
  const item = L.getById(parseInt(req.params.id, 10));
  if (!item || item.status !== 'published' || item.kind !== 'paper') return res.redirect('/question-papers');
  if (req.session.teacherId) return res.redirect(`/question-papers/claim?id=${item.id}`);
  req.session.libraryUse = item.id;
  res.redirect('/signup?src=library-use&next=/question-papers/claim');
});

router.get('/question-papers/claim', requireTeacher, (req, res) => {
  const id = parseInt(req.query.id, 10) || req.session.libraryUse;
  req.session.libraryUse = null;
  const item = id && L.getById(id);
  if (!item || item.status !== 'published' || item.kind !== 'paper') return res.redirect('/papers');
  const paperId = copyToTeacher(req.teacher.id, item);
  res.redirect(`/papers/${paperId}?notice=${encodeURIComponent('Paper added from the free library. Edit any question, print 4 shuffled sets or grade it by OMR.')}`);
});

// Teacher adds their free paper to the library (from the result page).
router.post('/question-papers/submit/:token', (req, res) => {
  const paper = F.getPaper(req.params.token);
  if (!paper) return res.redirect('/free-question-paper-generator');
  L.submitFreePaper({ ...paper, token: req.params.token });
  res.redirect(`/free-question-paper-generator/p/${req.params.token}?shared=1`);
});

// ---- Public pages ------------------------------------------------------------

router.get(/^\/question-papers(?:\/(.*))?$/, (req, res, next) => {
  const segs = String(req.params[0] || '').split('/').filter(Boolean);
  let medium = 'English';
  if (segs.length && L.mediumFromSlug(segs[0])) medium = L.mediumFromSlug(segs.shift());
  else if (segs.length && /-medium$/.test(segs[0])) return next();
  const base = L.basePath(medium);
  const crumbs = [{ name: 'Question papers', href: '/question-papers' }];
  if (medium !== 'English') crumbs.push({ name: `${medium} medium`, href: base });

  if (!segs.length) return medium === 'English' ? hub(req, res) : classList(req, res, medium, crumbs);

  const m = /^class-(\d+)$/.exec(segs[0]);
  const cls = m && parseInt(m[1], 10);
  if (!cls || !S.CLASSES.includes(cls)) return next();
  crumbs.push({ name: `Class ${cls}`, href: `${base}/class-${cls}` });
  if (segs.length === 1) return classPage(req, res, { cls, medium, crumbs });

  const subject = segs[1];
  if (!S.subjectsFor(cls).includes(subject)) return next();
  crumbs.push({ name: S.SUBJECTS[subject].name, href: `${base}/class-${cls}/${subject}` });
  if (segs.length === 2) return subjectPage(req, res, { cls, subject, medium, crumbs });

  if (segs.length > 4) return next();
  const item = L.getPublished(`/${['question-papers', ...(medium !== 'English' ? [L.mediumSlug(medium)] : []), ...segs].join('/')}`);
  if (!item) return next();
  return itemPage(req, res, item, crumbs).catch(next);
});

function hub(req, res) {
  const idx = L.publishedIndex();
  const total = L.publishedCount();
  const classes = S.CLASSES.map((cls) => ({
    cls,
    subjects: S.subjectsFor(cls).map((subject) => {
      const n = Object.keys(idx).filter((k) => k.startsWith(`${cls}|${subject}|`) && k.includes('|English|')).reduce((a, k) => a + idx[k], 0);
      return { subject, name: S.SUBJECTS[subject].name, n };
    })
  }));
  res.render('library_hub', {
    indexable: total > 0,
    canonicalUrl: `${SITE_ORIGIN}/question-papers`,
    title: 'Free Chapter-wise Question Papers with Answers, Class 6 to 12 | ClassCoach',
    description: 'Free chapter-wise question papers, MCQs and worksheets with answers for Class 6 to 12 Maths, Science, Social Science, Physics, Chemistry and Biology. In English, Hindi, Tamil and more. Print or use online.',
    total,
    classes,
    mediums: L.mediumsWithContent(),
    recent: L.recent(10).map((i) => ({ ...i, d: L.describe(i) })),
    crumbsLd: crumbsLd([{ name: 'Question papers', href: '/question-papers' }])
  });
}

function classList(req, res, medium, crumbs) {
  const base = L.basePath(medium);
  const classes = S.CLASSES.map((cls) => ({ cls, n: L.publishedCount({ cls, medium }) }));
  const total = classes.reduce((a, c) => a + c.n, 0);
  res.render('library_list', {
    indexable: total > 0,
    canonicalUrl: `${SITE_ORIGIN}${base}`,
    title: `${medium} Medium Question Papers with Answers, Class 6 to 12 (Chapter-wise) | ClassCoach`,
    description: `Free chapter-wise ${medium} medium question papers with answer keys for Class 6 to 12 Maths, Science and more. Printable, written in ${medium}.`,
    h1: `${medium} medium question papers with answers`,
    intro: `Chapter-wise question papers written in ${medium}, with MCQs, short and long answer questions and a full answer key. Free to print and use in class.`,
    crumbs,
    crumbsLdJson: crumbsLd(crumbs),
    rows: classes.map((c) => ({ label: `Class ${c.cls}`, href: `${base}/class-${c.cls}`, n: c.n })),
    generator: generatorLink('', 'science', '', medium),
    medium
  });
}

function classPage(req, res, { cls, medium, crumbs }) {
  const base = L.basePath(medium);
  const rows = S.subjectsFor(cls).map((subject) => ({
    label: `Class ${cls} ${S.SUBJECTS[subject].name}`,
    href: `${base}/class-${cls}/${subject}`,
    n: L.publishedCount({ cls, subject, medium }),
    chapters: S.chaptersFor(cls, subject).length
  }));
  const total = rows.reduce((a, r) => a + r.n, 0);
  const mw = mediumWord(medium);
  res.render('library_list', {
    indexable: total > 0,
    canonicalUrl: `${SITE_ORIGIN}${base}/class-${cls}`,
    title: `${mw}Class ${cls} Chapter-wise Question Papers with Answers (Free) | ClassCoach`,
    description: `Free ${mw.toLowerCase()}Class ${cls} question papers for every chapter of ${rows.map((r) => r.label.replace(`Class ${cls} `, '')).join(', ')}, with answer keys${medium === 'English' ? ', MCQs and worksheets' : ''}. Print or use online.`,
    h1: `${mw}Class ${cls} question papers with answers`,
    intro: `Pick a subject to see every chapter. Each chapter has a printable question paper with an answer key${medium === 'English' ? ', an MCQ practice set and a worksheet' : ''}.`,
    crumbs,
    crumbsLdJson: crumbsLd(crumbs),
    rows,
    generator: generatorLink(cls, 'science', '', medium),
    medium
  });
}

function subjectPage(req, res, { cls, subject, medium, crumbs }) {
  const base = L.basePath(medium);
  const subj = S.SUBJECTS[subject];
  const idx = L.publishedIndex();
  const chapters = S.chaptersFor(cls, subject).map((ch) => {
    const key = (med, kind) => idx[`${cls}|${subject}|${ch.slug}|${med}|${kind}`] || 0;
    const chBase = `${base}/class-${cls}/${subject}/${ch.slug}`;
    const links = [];
    const papers = key(medium, 'paper');
    if (papers) {
      const sets = db.prepare("SELECT variant, path FROM library_items WHERE status = 'published' AND kind = 'paper' AND cls = ? AND subject = ? AND chapter_slug = ? AND medium = ? ORDER BY variant").all(cls, subject, ch.slug, medium);
      sets.forEach((s, i) => links.push({ label: i === 0 ? 'Question paper' : `Set ${s.variant}`, href: s.path }));
    }
    if (medium === 'English') {
      if (key('English', 'mcq')) links.push({ label: 'MCQs', href: `${chBase}/mcq` });
      if (key('English', 'worksheet')) links.push({ label: 'Worksheet', href: `${chBase}/worksheet` });
    }
    return { ...ch, label: S.chapterLabel(ch), links, make: generatorLink(cls, subject, S.chapterLabel(ch), medium) };
  });
  const total = chapters.reduce((a, c) => a + c.links.length, 0);
  const mw = mediumWord(medium);
  const otherMediums = L.mediumsWithContent().filter((m) => m.medium !== medium);
  res.render('library_subject', {
    indexable: total > 0,
    canonicalUrl: `${SITE_ORIGIN}${base}/class-${cls}/${subject}`,
    title: `${mw}Class ${cls} ${subj.name} Chapter-wise Question Papers with Answers | ClassCoach`,
    description: `Free ${mw.toLowerCase()}Class ${cls} ${subj.name} question papers for all ${chapters.length} chapters, with answer keys${medium === 'English' ? ', chapter-wise MCQs and worksheets' : ''}. Printable and free.`,
    h1: `${mw}Class ${cls} ${subj.name}: chapter-wise question papers with answers`,
    crumbs,
    crumbsLdJson: crumbsLd(crumbs),
    cls,
    subject,
    subj,
    medium,
    chapters,
    total,
    otherMediums: otherMediums.map((m) => ({ ...m, href: `${L.basePath(m.medium)}/class-${cls}/${subject}` })),
    englishHref: medium !== 'English' ? `/question-papers/class-${cls}/${subject}` : null,
    generator: generatorLink(cls, subject, '', medium)
  });
}

async function itemPage(req, res, item, crumbs, preview) {
  const d = L.describe(item);
  const chapters = S.chaptersFor(item.cls, item.subject);
  const pos = chapters.findIndex((c) => c.slug === item.chapter_slug);
  const base = L.basePath(item.medium);
  const near = (c) => c && { label: S.chapterLabel(c), href: `${base}/class-${item.cls}/${item.subject}/${c.slug}` };
  const siblings = L.chapterItems(item.cls, item.subject, item.chapter_slug);
  crumbs = [...crumbs, { name: d.chLabel, href: `${base}/class-${item.cls}/${item.subject}/${item.chapter_slug}` }];
  if (item.kind !== 'paper' || item.variant > 1) crumbs.push({ name: item.kind === 'paper' ? `Set ${item.variant}` : L.KIND_LABEL[item.kind], href: item.path || '#' });
  if (!preview) L.countView(item.id);

  const count =
    item.kind === 'paper'
      ? item.content.sections.reduce((a, s) => a + s.questions.length, 0)
      : item.kind === 'mcq'
        ? item.content.questions.length
        : ['fill', 'tf', 'match', 'oneword', 'short'].reduce((a, k) => a + item.content[k].length, 0);
  const descr = {
    paper: `Free ${mediumWord(item.medium).toLowerCase()}Class ${item.cls} ${d.subj.name} ${d.chLabel} question paper: ${count} questions (MCQ, short and long answer) with a full answer key and marking points. Print it or give it as an online test.`,
    mcq: `${count} Class ${item.cls} ${d.subj.name} ${d.chLabel} MCQs with answers and explanations. Free chapter-wise practice for school and board exams.`,
    worksheet: `Free printable Class ${item.cls} ${d.subj.name} ${d.chLabel} worksheet: fill in the blanks, true or false, match the following, one-word and short answers, with answers.`
  }[item.kind];

  const pageUrl = `${SITE_ORIGIN}${item.path || ''}`;
  // Printed copies carry a QR code back to this page (answers, more papers).
  const qr = await QRCode.toString(`${pageUrl}?utm_source=print&utm_medium=qr`, { type: 'svg', margin: 0, errorCorrectionLevel: 'M' }).catch(() => '');
  const tmTests = await L.testmandiTests(item).catch(() => []);
  const shareText = `Free ${d.h1.replace(/: /, ' – ')}${item.kind === 'paper' ? ' (printable, with answer key)' : ''}`;
  res.render(`library_${item.kind}`, {
    qr,
    tmTests,
    share: { text: shareText, url: pageUrl },
    indexable: !preview,
    preview: !!preview,
    canonicalUrl: `${SITE_ORIGIN}${item.path}`,
    title: d.title,
    description: descr,
    item,
    d,
    count,
    crumbs,
    crumbsLdJson: crumbsLd(crumbs),
    prev: near(chapters[pos - 1]),
    next: near(chapters[pos + 1]),
    siblings,
    subjectHref: `${base}/class-${item.cls}/${item.subject}`,
    englishHref: item.medium !== 'English' ? `/question-papers/class-${item.cls}/${item.subject}/${item.chapter_slug}` : null,
    generator: generatorLink(item.cls, item.subject, S.chapterLabel(d.ch), item.medium)
  });
}

// ---- Daily quiz Short (shorts-bot/quiz.mjs) -------------------------------------
// GET  /api/library/short?date=YYYY-MM-DD → the day's MCQ set (same set on re-runs)
// POST /api/library/short { date, videoId } → remember the YouTube upload
// Both need x-upload-key = PROMO_UPLOAD_KEY, like the promo video API.

function requireKey(req, res, next) {
  const crypto = require('crypto');
  const expected = process.env.PROMO_UPLOAD_KEY;
  if (!expected) return res.status(503).json({ error: 'PROMO_UPLOAD_KEY is not set' });
  const a = Buffer.from(String(req.get('x-upload-key') || ''));
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return res.status(401).json({ error: 'Bad upload key' });
  next();
}
const isDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d || ''));
const shortKey = (date) => `library_short_${date}`;
const getShort = (date) => {
  const r = db.prepare('SELECT value FROM app_meta WHERE key = ?').get(shortKey(date));
  return r ? JSON.parse(r.value) : null;
};
const setShort = (date, v) => db.prepare('INSERT INTO app_meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(shortKey(date), JSON.stringify(v));

router.get('/api/library/short', requireKey, (req, res) => {
  const date = req.query.date;
  if (!isDate(date)) return res.status(400).json({ error: 'Bad date' });
  let pick = getShort(date);
  if (!pick) {
    // Next MCQ bank not yet used for a Short (board classes first), else start over.
    const used = new Set(db.prepare("SELECT value FROM app_meta WHERE key LIKE 'library_short_%'").all().map((r) => JSON.parse(r.value).id));
    const all = db.prepare("SELECT id FROM library_items WHERE status = 'published' AND kind = 'mcq' ORDER BY priority, published_at, id").all().map((r) => r.id);
    const id = all.find((x) => !used.has(x)) || all[(used.size || 0) % (all.length || 1)];
    if (!id) return res.json({ date, item: null });
    pick = { id, videoId: null };
    setShort(date, pick);
  }
  const item = L.getById(pick.id);
  if (!item || item.status !== 'published') return res.json({ date, item: null });
  const d = L.describe(item);
  const paper = L.chapterItems(item.cls, item.subject, item.chapter_slug).papers[0];
  // Three short questions read best on a phone screen: easy → medium → hard.
  const qs = item.content.questions
    .filter((q) => q.text.length <= 170 && q.options.every((o) => o.length <= 60))
    .sort((a, b) => ['easy', 'medium', 'hard'].indexOf(a.difficulty) - ['easy', 'medium', 'hard'].indexOf(b.difficulty));
  const pickQs = [qs[0], qs[Math.floor(qs.length / 2)], qs[qs.length - 1]].filter((q, i, a) => q && a.indexOf(q) === i);
  res.json({
    date,
    videoId: pick.videoId,
    item: {
      cls: item.cls,
      subject: d.subj.name,
      chapter: d.ch.name,
      chLabel: d.chLabel,
      mcqUrl: `${SITE_ORIGIN}${item.path}`,
      paperUrl: paper ? `${SITE_ORIGIN}${paper.path}` : `${SITE_ORIGIN}${item.path}`,
      questions: pickQs.map((q) => ({ text: q.text, options: q.options, correct: q.correct, explanation: q.explanation }))
    }
  });
});

router.post('/api/library/short', requireKey, express.json(), (req, res) => {
  const { date, videoId } = req.body || {};
  if (!isDate(date) || !/^[\w-]{6,20}$/.test(String(videoId || ''))) return res.status(400).json({ error: 'Bad date or videoId' });
  const pick = getShort(date);
  if (!pick) return res.status(404).json({ error: 'No Short picked for that date' });
  setShort(date, { ...pick, videoId });
  res.json({ ok: true });
});

// ---- Admin -------------------------------------------------------------------

const ids = (v) => (Array.isArray(v) ? v : [v]).map((x) => parseInt(x, 10)).filter(Boolean);

router.get('/admin/library', requireAdminSession, (req, res) => {
  const f = {
    status: req.query.status || 'draft',
    kind: req.query.kind || '',
    cls: req.query.cls ? parseInt(req.query.cls, 10) : '',
    subject: req.query.subject || '',
    medium: req.query.medium || '',
    source: req.query.source || ''
  };
  const items = L.list({ ...f, status: f.status === 'all' ? '' : f.status, limit: f.status === 'submitted' ? 100 : 200 }).map((i) => ({ ...i, label: i.path ? L.describe(i).h1 : `${i.meta.className ? 'Class ' + i.meta.className + ' ' : ''}${i.meta.subject || ''}: ${i.meta.topics || ''}`, coverable: i.path ? true : L.coverable(i) }));
  res.render('admin_library', {
    title: 'Question paper library — ClassCoach Admin',
    sub: f.status === 'submitted' ? { ...L.submittedCounts(), ai: L.aiMatchingState() } : null,
    stats: L.stats(),
    settings: { publish_per_day: L.setting('publish_per_day'), generate_per_day: L.setting('generate_per_day'), generation_paused: L.setting('generation_paused') },
    f,
    items,
    classes: S.CLASSES,
    subjects: S.SUBJECTS,
    syllabus: S.CLASSES.map((cls) => ({ cls, subjects: S.subjectsFor(cls).map((s) => ({ key: s, name: S.SUBJECTS[s].name, chapters: S.chaptersFor(cls, s) })) })),
    mediums: Object.keys(S.MEDIUMS),
    notice: req.query.notice || '',
    error: req.query.error || ''
  });
});

const back = (req, res, notice, error) => {
  const to = String(req.body.back || '/admin/library');
  const sep = to.includes('?') ? '&' : '?';
  res.redirect(`${to.startsWith('/admin/library') ? to : '/admin/library'}${sep}${error ? 'error=' + encodeURIComponent(error) : 'notice=' + encodeURIComponent(notice)}`);
};

router.post('/admin/library/queue', requireAdminSession, (req, res) => {
  const kinds = [].concat(req.body.kinds || []).filter((k) => L.KINDS.includes(k));
  const classes = ids(req.body.classes || []).filter((c) => S.CLASSES.includes(c));
  const subjects = [].concat(req.body.subjects || []).filter((s) => S.SUBJECTS[s]);
  // One medium from the form, or several from a quick-start button.
  const mediums = [].concat(req.body.medium || 'English').filter((m) => m === 'English' || S.MEDIUMS[m]);
  if (!kinds.length || !classes.length || !mediums.length) return back(req, res, null, 'Pick at least one type and one class.');
  const n = mediums.reduce((a, medium) => a + L.queue({ kinds, classes, subjects, medium }), 0);
  L.tick();
  back(req, res, `${n} new page(s) queued for writing. Already-made pages were skipped.`);
});

router.post('/admin/library/settings', requireAdminSession, (req, res) => {
  const num = (v, min, max) => Math.max(min, Math.min(max, parseInt(v, 10) || 0));
  if (req.body.publish_per_day !== undefined) L.setSetting('publish_per_day', num(req.body.publish_per_day, 0, 500));
  if (req.body.generate_per_day !== undefined) L.setSetting('generate_per_day', num(req.body.generate_per_day, 0, 3000));
  if (req.body.toggle_pause) L.setSetting('generation_paused', L.setting('generation_paused') ? 0 : 1);
  back(req, res, 'Settings saved.');
});

router.post('/admin/library/action', requireAdminSession, (req, res) => {
  const list = ids(req.body.ids || []);
  const action = req.body.action;
  if (!list.length) return back(req, res, null, 'Tick at least one row.');
  let n = 0;
  if (action === 'approve') n = L.approve(list);
  else if (action === 'publish_now') {
    L.approve(list);
    n = L.publish(list);
  } else if (action === 'reject') n = L.reject(list);
  else if (action === 'unpublish') n = L.unpublish(list);
  else if (action === 'regenerate') {
    n = L.regenerate(list);
    L.tick();
  } else return back(req, res, null, 'Unknown action.');
  back(req, res, `${n} row(s) updated (${action.replace('_', ' ')}).`);
});

router.get('/admin/library/share', requireAdminSession, (req, res) => {
  const hours = [24, 72, 168].includes(parseInt(req.query.hours, 10)) ? parseInt(req.query.hours, 10) : 24;
  res.render('admin_library_share', { title: 'Share pack — ClassCoach Admin', pack: L.sharePack(hours), hours });
});

// ---- Library bundles on TestMandi ---------------------------------------------
// One printable PDF per class + subject (all published English chapter papers,
// MCQ banks and worksheets, with answers), sold on TestMandi by the official
// "Raise" seller. The free pages stay free; the bundle sells convenience.
const OFFICIAL_SELLER = () => process.env.TESTMANDI_OFFICIAL_SELLER || 'raiseacademy999@gmail.com';
const bundleKey = (cls, subject) => `tm_bundle_${cls}-${subject}`;
const bundleState = (cls, subject) => {
  const r = db.prepare('SELECT value FROM app_meta WHERE key = ?').get(bundleKey(cls, subject));
  return r ? JSON.parse(r.value) : null;
};
function bundleChapters(cls, subject) {
  const rows = db
    .prepare("SELECT * FROM library_items WHERE status = 'published' AND medium = 'English' AND variant = 1 AND cls = ? AND subject = ?")
    .all(cls, subject);
  return S.chaptersFor(cls, subject)
    .map((ch) => {
      const of = (kind) => {
        const r = rows.find((x) => x.chapter_slug === ch.slug && x.kind === kind);
        return r ? JSON.parse(r.content_json) : null;
      };
      return { label: S.chapterLabel(ch), paper: of('paper'), mcq: of('mcq'), worksheet: of('worksheet') };
    })
    .filter((c) => c.paper || c.mcq || c.worksheet);
}

router.get('/admin/library/bundles', requireAdminSession, (req, res) => {
  const net = require('../lib/network');
  const rows = [];
  S.CLASSES.forEach((cls) =>
    S.subjectsFor(cls).forEach((subject) => {
      const chapters = bundleChapters(cls, subject);
      if (!chapters.length) return;
      const items = chapters.reduce((a, c) => a + !!c.paper + !!c.mcq + !!c.worksheet, 0);
      rows.push({ cls, subject, name: S.SUBJECTS[subject].name, total: S.chaptersFor(cls, subject).length, chapters: chapters.length, items, state: bundleState(cls, subject) });
    })
  );
  res.render('admin_library_bundles', { title: 'Bundles on TestMandi — ClassCoach Admin', rows, on: net.testmandiOn(), seller: OFFICIAL_SELLER(), notice: req.query.notice || '', error: req.query.error || '' });
});

router.post('/admin/library/bundles/:cls/:subject', requireAdminSession, async (req, res) => {
  const net = require('../lib/network');
  const PDF = require('../lib/paperPdf');
  const cls = parseInt(req.params.cls, 10);
  const subject = req.params.subject;
  const go = (k, m) => res.redirect(`/admin/library/bundles?${k}=${encodeURIComponent(m)}`);
  if (!S.subjectsFor(cls).includes(subject)) return go('error', 'Unknown class or subject.');
  const price = Math.round(Number(req.body.price));
  if (!(price >= 9 && price <= 9999)) return go('error', 'Price must be between ₹9 and ₹9,999.');
  if (!net.testmandiOn()) return go('error', 'TestMandi link is not switched on (TESTMANDI_NETWORK_KEY).');
  const chapters = bundleChapters(cls, subject);
  if (!chapters.length) return go('error', 'Nothing published for this subject yet.');
  const subj = S.SUBJECTS[subject].name;
  const total = S.chaptersFor(cls, subject).length;
  const complete = chapters.length === total;
  const title = `Class ${cls} ${subj}: ${complete ? 'All ' + total : chapters.length} Chapter-wise Question Papers, MCQs & Worksheets (with Answers)`;
  try {
    const { pdf, pages } = await PDF.bundlePdf({
      title: `Class ${cls} ${subj}`,
      subtitle: `Chapter-wise question papers, MCQs and worksheets with answer keys · ${chapters.length} of ${total} chapters`,
      chapters,
      note: 'Single chapters are free to view on www.classcoach.in/question-papers. This pack puts them all in one printable PDF with answer keys, ready for class tests, homework and revision.',
      footer: `Class ${cls} ${subj} chapter-wise pack · Raise Academy · classcoach.in`
    });
    const seller = OFFICIAL_SELLER();
    await net.tmSeller({ email: seller, name: 'Raise', phone: '', dir_display_name: 'Raise', email_verified: 1 });
    const d = await net.tmPublishResource({
      sellerEmail: seller,
      ref: `bundle:${cls}-${subject}`,
      title: title.slice(0, 140),
      description: [
        `One printable PDF (${pages} A4 pages) for Class ${cls} ${subj} teachers and students: for each chapter, a question paper with answer key and marking points, an MCQ practice set with answers and explanations, and a worksheet (fill in the blanks, true/false, match the following, short answers) with answers.`,
        '',
        `Chapters (${chapters.length} of ${total}): ${chapters.map((c) => c.label).join('; ')}.`,
        '',
        'Preview any chapter free at www.classcoach.in/question-papers before you buy.'
      ].join('\n'),
      resourceType: 'Question bank',
      grade: net.tmGrade(cls),
      subject: subj,
      category: cls === 10 ? 'Class 10 Boards' : cls === 12 ? 'Class 12 Boards' : '',
      language: 'English',
      tags: [`Class ${cls}`, subj, 'Question papers', 'MCQ', 'Worksheets', 'CBSE'],
      pages,
      price,
      fileName: `Class ${cls} ${subj} chapter-wise pack.pdf`,
      pdfBase64: pdf.toString('base64')
    });
    db.prepare('INSERT INTO app_meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(
      bundleKey(cls, subject),
      JSON.stringify({ url: d.url, price, chapters: chapters.length, items: chapters.reduce((a, c) => a + !!c.paper + !!c.mcq + !!c.worksheet, 0), pages, at: new Date().toISOString() })
    );
    go('notice', `Class ${cls} ${subj} bundle ${d.created ? 'is on sale' : 'updated'} on TestMandi at ₹${price} (${pages} pages).`);
  } catch (e) {
    console.error('[Library] bundle failed:', e.message);
    go('error', e.status && e.status < 500 ? `TestMandi: ${e.message}` : `Couldn't list the bundle: ${e.message}`);
  }
});

router.post('/admin/library/import-free', requireAdminSession, (req, res) => {
  const n = L.importFreePapers();
  back(req, res, `${n} free paper(s) from the last 30 days added for review.`);
});

router.post('/admin/library/reject-uncoverable', requireAdminSession, (req, res) => {
  const n = L.rejectUncoverable();
  back(req, res, `${n} paper(s) on subjects the library doesn't have were rejected.`);
});

router.post('/admin/library/ai-match', requireAdminSession, (req, res) => {
  const st = L.startAiMatching();
  back(req, res, st.total ? `AI is suggesting chapters for ${st.total} paper(s). Refresh this page in a few minutes.` : 'No papers left for AI to match.');
});

router.post('/admin/library/approve-suggested', requireAdminSession, (req, res) => {
  const n = L.approveSuggested();
  back(req, res, `${n} teacher paper(s) approved on their suggested chapter. They go live with the daily publishing batches.`);
});

router.post('/admin/library/:id/attach', requireAdminSession, (req, res) => {
  const [cls, subject, chapterSlug] = String(req.body.chapter || '').split('|');
  try {
    const path = L.attach(parseInt(req.params.id, 10), { cls: parseInt(cls, 10), subject, chapterSlug, medium: req.body.medium });
    back(req, res, `Approved. It goes live at ${path} with the next publishing batch.`);
  } catch (err) {
    back(req, res, null, err.message);
  }
});

router.get('/admin/library/:id', requireAdminSession, (req, res, next) => {
  const item = L.getById(parseInt(req.params.id, 10));
  if (!item) return next();
  if (!item.path) {
    // Teacher paper not yet attached: show it with the print view.
    const P = require('../lib/papers');
    const paper = { ...item, header: item.content.header, sections_json: JSON.stringify(item.content.sections), seed: 1, title: 'Teacher paper' };
    return res.render('paper_print', { paper, header: paper.header, view: P.setView(paper, 0), showSet: false, answerKey: req.query.key === '1' });
  }
  const base = L.basePath(item.medium);
  const crumbs = [{ name: 'Question papers', href: '/question-papers' }];
  if (item.medium !== 'English') crumbs.push({ name: `${item.medium} medium`, href: base });
  crumbs.push({ name: `Class ${item.cls}`, href: `${base}/class-${item.cls}` });
  crumbs.push({ name: S.SUBJECTS[item.subject].name, href: `${base}/class-${item.cls}/${item.subject}` });
  itemPage(req, res, item, crumbs, true).catch(next);
});

module.exports = router;
