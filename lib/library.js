// Free question paper library: permanent, indexable, chapter-wise pages that
// bring teachers to ClassCoach from Google (routes/library.js).
//
// Three kinds of item per chapter:
//   paper     – a full chapter test (MCQ + short + long) with answer key,
//               in English or in a regional medium (Hindi, Tamil, ...)
//   mcq       – a 20-question MCQ bank with answers and explanations
//   worksheet – fill in the blanks, true/false, match, one word, short answers
// Teachers can also add a free paper they made to the library; the admin
// attaches it to a chapter and approves it (source = 'teacher').
//
// Life of an item:
//   queued → generating → draft (passed checks) → approved → published
//                       ↘ failed (after 2 tries)     ↘ rejected
//   submitted (teacher paper waiting for the admin) → approved → published
// Approved items go live a few at a time each day (publish_per_day), so
// Google sees a steady trickle of new pages instead of a sudden flood.
const db = require('./db');
const S = require('./syllabus');
const P = require('./papers');
const { complete, extractJsonObject } = require('./ai');

db.exec(`
CREATE TABLE IF NOT EXISTS library_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,                -- paper | mcq | worksheet
  cls INTEGER,
  subject TEXT NOT NULL DEFAULT '',
  chapter_slug TEXT NOT NULL DEFAULT '',
  medium TEXT NOT NULL DEFAULT 'English',
  variant INTEGER NOT NULL DEFAULT 1, -- 2, 3, ... for extra papers on the same chapter
  path TEXT UNIQUE,                  -- public URL path, set once attached to a chapter
  content_json TEXT NOT NULL DEFAULT '{}',
  meta_json TEXT NOT NULL DEFAULT '{}', -- teacher submissions: what they typed
  status TEXT NOT NULL DEFAULT 'queued',
  source TEXT NOT NULL DEFAULT 'ai',  -- ai | teacher
  priority INTEGER NOT NULL DEFAULT 5,
  attempts INTEGER NOT NULL DEFAULT 0,
  error TEXT NOT NULL DEFAULT '',
  views INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  generated_at TEXT,
  published_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_library_status ON library_items(status, priority, id);
CREATE INDEX IF NOT EXISTS idx_library_chapter ON library_items(cls, subject, chapter_slug, medium);
`);
// A restart mid-generation leaves rows stuck in 'generating'.
db.prepare("UPDATE library_items SET status = 'queued' WHERE status = 'generating'").run();

const KINDS = ['paper', 'mcq', 'worksheet'];
const KIND_LABEL = { paper: 'Question paper', mcq: 'MCQs', worksheet: 'Worksheet' };

// ---- Settings (app_meta) -------------------------------------------------

const DEFAULTS = { publish_per_day: 40, generate_per_day: 300, generation_paused: 0 };
function setting(key) {
  const row = db.prepare('SELECT value FROM app_meta WHERE key = ?').get(`library_${key}`);
  return row ? Number(row.value) : DEFAULTS[key];
}
function setSetting(key, value) {
  db.prepare('INSERT INTO app_meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(`library_${key}`, String(value));
}

// ---- Paths ---------------------------------------------------------------

const mediumSlug = (medium) => `${String(medium).toLowerCase()}-medium`;
const mediumFromSlug = (slug) => {
  const m = /^([a-z]+)-medium$/.exec(slug || '');
  if (!m) return null;
  return Object.keys(S.MEDIUMS).find((x) => x.toLowerCase() === m[1]) || null;
};
const basePath = (medium) => (medium && medium !== 'English' ? `/question-papers/${mediumSlug(medium)}` : '/question-papers');

function pathFor({ kind, cls, subject, chapter_slug, medium, variant }) {
  const ch = `${basePath(medium)}/class-${cls}/${subject}/${chapter_slug}`;
  if (kind === 'mcq') return `${ch}/mcq`;
  if (kind === 'worksheet') return `${ch}/worksheet`;
  return variant > 1 ? `${ch}/set-${variant}` : ch;
}

// ---- Reading -------------------------------------------------------------

function parse(row) {
  if (!row) return null;
  return { ...row, content: JSON.parse(row.content_json || '{}'), meta: JSON.parse(row.meta_json || '{}') };
}

const getById = (id) => parse(db.prepare('SELECT * FROM library_items WHERE id = ?').get(id));
const getPublished = (path) => parse(db.prepare("SELECT * FROM library_items WHERE path = ? AND status = 'published'").get(path));

function countView(id) {
  db.prepare('UPDATE library_items SET views = views + 1 WHERE id = ?').run(id);
}

// Published items for one chapter: { paper: [..], mcq, worksheet, mediums: [..] }
function chapterItems(cls, subject, chapterSlug) {
  const rows = db
    .prepare("SELECT id, kind, medium, variant, path FROM library_items WHERE status = 'published' AND cls = ? AND subject = ? AND chapter_slug = ? ORDER BY variant")
    .all(cls, subject, chapterSlug);
  const english = rows.filter((r) => r.medium === 'English');
  return {
    papers: english.filter((r) => r.kind === 'paper'),
    mcq: english.find((r) => r.kind === 'mcq') || null,
    worksheet: english.find((r) => r.kind === 'worksheet') || null,
    mediums: rows.filter((r) => r.kind === 'paper' && r.medium !== 'English' && r.variant === 1)
  };
}

// Counts of published items, keyed "cls|subject|chapter|medium|kind".
function publishedIndex() {
  const idx = {};
  db.prepare("SELECT cls, subject, chapter_slug, medium, kind, COUNT(*) AS n FROM library_items WHERE status = 'published' GROUP BY 1, 2, 3, 4, 5")
    .all()
    .forEach((r) => (idx[`${r.cls}|${r.subject}|${r.chapter_slug}|${r.medium}|${r.kind}`] = r.n));
  return idx;
}

function publishedCount(where = {}) {
  const conds = ["status = 'published'"];
  const params = [];
  ['cls', 'subject', 'medium', 'kind'].forEach((k) => {
    if (where[k] !== undefined) {
      conds.push(`${k} = ?`);
      params.push(where[k]);
    }
  });
  return db.prepare(`SELECT COUNT(*) AS c FROM library_items WHERE ${conds.join(' AND ')}`).get(...params).c;
}

function mediumsWithContent() {
  return db.prepare("SELECT medium, COUNT(*) AS n FROM library_items WHERE status = 'published' AND medium != 'English' GROUP BY medium ORDER BY n DESC").all();
}

function recent(limit = 12) {
  return db.prepare("SELECT * FROM library_items WHERE status = 'published' ORDER BY published_at DESC, id DESC LIMIT ?").all(limit).map(parse);
}

// ---- Titles ----------------------------------------------------------------

function describe(item) {
  const subj = S.SUBJECTS[item.subject] || { name: item.subject };
  const ch = S.findChapter(item.cls, item.subject, item.chapter_slug) || { name: item.chapter_slug, no: null };
  const chLabel = ch.no ? `Chapter ${ch.no} ${ch.name}` : ch.name;
  const medium = item.medium && item.medium !== 'English' ? `${item.medium} Medium ` : '';
  const set = item.variant > 1 ? ` (Set ${item.variant})` : '';
  const what = {
    paper: `Question Paper with Answers${set}`,
    mcq: 'MCQ Questions with Answers',
    worksheet: 'Worksheet with Answers'
  }[item.kind];
  return {
    subj,
    ch,
    chLabel,
    h1: `${medium}Class ${item.cls} ${subj.name} ${chLabel}: ${what}`,
    title: `${medium}Class ${item.cls} ${subj.name} ${chLabel} ${what} | ClassCoach`.replace(/\s+/g, ' ')
  };
}

// ---- Generation -------------------------------------------------------------

const MCQ_PROMPT = ({ cls, subj, chLabel }) => `You are an experienced Indian school teacher writing a chapter-wise MCQ practice set.

Class: ${cls}
Subject: ${subj}
Chapter: ${chLabel} (NCERT / CBSE syllabus; also taught in state boards)

Write exactly 20 multiple-choice questions on this chapter only. Cover every important concept of the chapter in syllabus order. Mix: about 6 easy, 10 medium, 4 hard, including a few assertion-type or application questions where they suit the chapter. Each question has 4 options and exactly one correct answer. The explanation (1-2 sentences) says why the answer is right, so a student can learn from it. Facts, formulas and numbers must be correct for this class level.

Respond with ONLY a JSON object (no prose, no markdown fences) of this exact shape:
{"questions": [{"text": "...", "options": ["...", "...", "...", "..."], "correctIndex": 0, "explanation": "...", "difficulty": "easy|medium|hard"}]}
The JSON must be valid: escape any double quote inside a string as \\", and no comma after the last item of an array.`;

const WORKSHEET_PROMPT = ({ cls, subj, chLabel }) => `You are an experienced Indian school teacher making a printable worksheet for students.

Class: ${cls}
Subject: ${subj}
Chapter: ${chLabel} (NCERT / CBSE syllabus; also taught in state boards)

Write a worksheet on this chapter only, at the level of Class ${cls}:
- 8 fill in the blanks (use "_____" for the blank; answer = the missing word or phrase)
- 6 true or false statements (answer true or false; for false ones also give the corrected statement)
- match the following: 5 pairs (left item and its correct right item)
- 6 one-word / one-line answer questions
- 4 short answer questions (2-3 marks) with the key points of a full-marks answer
Facts must be correct. Do not repeat the same fact in two questions.

Respond with ONLY a JSON object (no prose, no markdown fences) of this exact shape:
{"fill": [{"q": "...", "a": "..."}],
 "tf": [{"q": "...", "a": true, "fix": "corrected statement if false, else empty"}],
 "match": [{"left": "...", "right": "..."}],
 "oneword": [{"q": "...", "a": "..."}],
 "short": [{"q": "...", "a": "key points"}]}
The JSON must be valid: escape any double quote inside a string as \\", and no comma after the last item of an array.`;

async function askJson(prompt, maxTokens) {
  for (let attempt = 1; ; attempt++) {
    const raw = await complete(prompt, { maxTokens });
    try {
      return extractJsonObject(raw);
    } catch (err) {
      try {
        return extractJsonObject(String(raw || '').replace(/,\s*([\]}])/g, '$1'));
      } catch (_) {
        if (attempt >= 2) throw err;
      }
    }
  }
}

const norm = (s) => String(s || '').trim().replace(/\s+/g, ' ');
const clip = (s, n) => norm(s).slice(0, n);
function noDupes(list, key) {
  const seen = new Set();
  return list.filter((x) => {
    const k = norm(key(x)).toLowerCase();
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
const validMcq = (q) => {
  if (!q || !q.text || !Array.isArray(q.options) || q.options.length !== 4 || !Number.isInteger(q.correctIndex) || q.correctIndex < 0 || q.correctIndex > 3) return false;
  const opts = q.options.map((o) => norm(o).toLowerCase());
  return opts.every(Boolean) && new Set(opts).size === 4;
};

// Share of letters written in the medium's script (0-1).
function scriptShare(text, medium) {
  const re = S.MEDIUMS[medium];
  if (!re) return 1;
  const letters = (String(text).match(/\p{L}/gu) || []).length;
  if (!letters) return 0;
  return (String(text).match(re) || []).length / letters;
}

async function generatePaper(item, d) {
  const header = {
    school: '',
    exam: 'Chapter test',
    className: String(item.cls),
    subject: d.subj.name,
    duration: 90,
    language: item.medium,
    instructions: 'All questions are compulsory.\nSection A has multiple choice questions of 1 mark each.\nSection B has short answer questions of 2 marks each.\nSection C has long answer questions of 5 marks each.'
  };
  const ai = await P.aiQuestions({
    header,
    topics: `${S.chapterLabel(d.ch)} — cover the whole chapter (NCERT / CBSE syllabus)`,
    sourceText: '',
    need: { mcq: 10, short: 5, long: 3 },
    mix: { easy: 30, medium: 50, hard: 20 },
    meter: {},
    language: item.medium
  });
  const mcq = noDupes(ai.mcq.filter((q) => q.options.length === 4 && new Set(q.options.map((o) => norm(o).toLowerCase())).size === 4), (q) => q.text);
  const short = noDupes(ai.short, (q) => q.text);
  const long = noDupes(ai.long, (q) => q.text);
  if (mcq.length < 8 || short.length < 4 || long.length < 2) throw new Error(`too few good questions (${mcq.length} MCQ, ${short.length} short, ${long.length} long)`);
  if (item.medium !== 'English') {
    const text = [...mcq.map((q) => q.text + q.options.join(' ')), ...short.map((q) => q.text), ...long.map((q) => q.text)].join(' ');
    const share = scriptShare(text, item.medium);
    if (share < 0.5) throw new Error(`not written in ${item.medium} (only ${Math.round(share * 100)}% ${item.medium} script)`);
  }
  const sections = [
    { key: 'A', type: 'mcq', title: 'Multiple choice questions', marks: 1, questions: mcq },
    { key: 'B', type: 'short', title: 'Short answer questions', marks: 2, questions: short },
    { key: 'C', type: 'long', title: 'Long answer questions', marks: 5, questions: long }
  ];
  return { header, sections };
}

async function generateMcq(item, d) {
  const out = await askJson(MCQ_PROMPT({ cls: item.cls, subj: d.subj.long, chLabel: S.chapterLabel(d.ch) }), 9000);
  const questions = noDupes((out.questions || []).filter(validMcq), (q) => q.text).map((q) => ({
    text: clip(q.text, 600),
    options: q.options.map((o) => clip(o, 200)),
    correct: q.correctIndex,
    explanation: clip(q.explanation, 600),
    difficulty: ['easy', 'medium', 'hard'].includes(q.difficulty) ? q.difficulty : ''
  }));
  if (questions.length < 16) throw new Error(`only ${questions.length} good MCQs`);
  if (questions.filter((q) => q.explanation).length < questions.length * 0.8) throw new Error('explanations missing');
  return { questions: questions.slice(0, 20) };
}

async function generateWorksheet(item, d) {
  const out = await askJson(WORKSHEET_PROMPT({ cls: item.cls, subj: d.subj.long, chLabel: S.chapterLabel(d.ch) }), 7000);
  const qa = (arr, n) => noDupes((Array.isArray(arr) ? arr : []).filter((x) => x && x.q && x.a !== undefined && x.a !== ''), (x) => x.q).slice(0, n);
  const ws = {
    fill: qa(out.fill, 8).map((x) => ({ q: clip(x.q, 400), a: clip(x.a, 200) })),
    tf: qa(out.tf, 6)
      .filter((x) => typeof x.a === 'boolean' || ['true', 'false'].includes(String(x.a).toLowerCase()))
      .map((x) => ({ q: clip(x.q, 400), a: x.a === true || String(x.a).toLowerCase() === 'true', fix: clip(x.fix, 400) })),
    match: noDupes((Array.isArray(out.match) ? out.match : []).filter((x) => x && x.left && x.right), (x) => x.left)
      .slice(0, 5)
      .map((x) => ({ left: clip(x.left, 160), right: clip(x.right, 160) })),
    oneword: qa(out.oneword, 6).map((x) => ({ q: clip(x.q, 400), a: clip(x.a, 200) })),
    short: qa(out.short, 4).map((x) => ({ q: clip(x.q, 500), a: clip(x.a, 1200) }))
  };
  const min = { fill: 6, tf: 4, match: 4, oneword: 4, short: 3 };
  const low = Object.keys(min).filter((k) => ws[k].length < min[k]);
  if (low.length) throw new Error(`too few items in: ${low.join(', ')}`);
  // Right-hand column of "match the following" is printed shuffled; keep
  // the order fixed per item so the page doesn't change between visits.
  const order = ws.match.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = (i * 7 + 3) % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  if (order.every((v, i) => v === i)) order.push(order.shift());
  ws.matchOrder = order;
  return ws;
}

async function generate(item) {
  const d = describe(item);
  if (item.kind === 'paper') return generatePaper(item, d);
  if (item.kind === 'mcq') return generateMcq(item, d);
  if (item.kind === 'worksheet') return generateWorksheet(item, d);
  throw new Error(`unknown kind ${item.kind}`);
}

// ---- Queue ---------------------------------------------------------------

// Lower runs (and publishes) first: English papers for board classes, then
// MCQ banks, worksheets, and regional mediums.
function priorityOf(kind, cls, medium) {
  let p = { paper: 1, mcq: 2, worksheet: 3 }[kind] || 5;
  if (medium !== 'English') p += 3;
  if (![10, 12].includes(cls)) p += 1;
  return p;
}

// Adds a queued row for every missing item. Returns how many were added.
function queue({ kinds, classes, subjects, medium }) {
  medium = medium || 'English';
  const insert = db.prepare(
    'INSERT OR IGNORE INTO library_items (kind, cls, subject, chapter_slug, medium, variant, path, status, source, priority) VALUES (?, ?, ?, ?, ?, 1, ?, \'queued\', \'ai\', ?)'
  );
  let added = 0;
  classes.forEach((cls) =>
    S.subjectsFor(cls)
      .filter((s) => !subjects || !subjects.length || subjects.includes(s))
      .forEach((subject) =>
        S.chaptersFor(cls, subject).forEach((ch) =>
          kinds.forEach((kind) => {
            if (kind !== 'paper' && medium !== 'English') return; // MCQ banks and worksheets are English only
            const item = { kind, cls, subject, chapter_slug: ch.slug, medium, variant: 1 };
            const r = insert.run(kind, cls, subject, ch.slug, medium, pathFor(item), priorityOf(kind, cls, medium));
            added += Number(r.changes || 0);
          })
        )
      )
  );
  return added;
}

// AI calls in the last 24 hours (each try counts), to cap the daily AI bill.
const generatedToday = () => db.prepare("SELECT COUNT(*) AS c FROM library_items WHERE generated_at > datetime('now', '-1 day')").get().c;

let running = 0;
const CONCURRENCY = 2;

async function workOne() {
  if (running >= CONCURRENCY || setting('generation_paused')) return;
  if (generatedToday() >= setting('generate_per_day')) return;
  const row = db.prepare("SELECT * FROM library_items WHERE status = 'queued' ORDER BY priority, id LIMIT 1").get();
  if (!row) return;
  db.prepare("UPDATE library_items SET status = 'generating', attempts = attempts + 1, generated_at = datetime('now'), updated_at = datetime('now') WHERE id = ?").run(row.id);
  running += 1;
  try {
    const content = await generate(row);
    db.prepare("UPDATE library_items SET status = 'draft', content_json = ?, error = '', updated_at = datetime('now') WHERE id = ?").run(JSON.stringify(content), row.id);
    console.log(`[Library] drafted #${row.id} ${row.path}`);
  } catch (err) {
    const again = row.attempts + 1 < 2;
    db.prepare("UPDATE library_items SET status = ?, error = ?, updated_at = datetime('now') WHERE id = ?").run(again ? 'queued' : 'failed', String(err.message || err).slice(0, 300), row.id);
    console.warn(`[Library] #${row.id} ${row.path} ${again ? 'will retry' : 'failed'}: ${err.message}`);
  } finally {
    running -= 1;
  }
}

function tick() {
  for (let i = 0; i < CONCURRENCY; i++) workOne().catch((e) => console.error('[Library] worker:', e.message));
}

// ---- Publishing -------------------------------------------------------------

let onPublish = () => {};
function setOnPublish(fn) {
  onPublish = fn;
}

function publishedToday() {
  // India day: midnight IST = 18:30 UTC the day before.
  return db.prepare("SELECT COUNT(*) AS c FROM library_items WHERE published_at >= datetime(date('now', '+330 minutes'), '-330 minutes')").get().c;
}

function publish(ids) {
  const stmt = db.prepare("UPDATE library_items SET status = 'published', published_at = datetime('now'), updated_at = datetime('now') WHERE id = ? AND status = 'approved' AND path IS NOT NULL");
  let n = 0;
  ids.forEach((id) => (n += Number(stmt.run(id).changes || 0)));
  if (n) onPublish();
  return n;
}

function publishDue() {
  const room = setting('publish_per_day') - publishedToday();
  if (room <= 0) return 0;
  const ids = db.prepare("SELECT id FROM library_items WHERE status = 'approved' AND path IS NOT NULL ORDER BY priority, id LIMIT ?").all(room).map((r) => r.id);
  const n = publish(ids);
  if (n) console.log(`[Library] published ${n} page(s)`);
  return n;
}

function start() {
  setInterval(tick, 15 * 1000).unref();
  // Free papers are deleted after 30 days; copy them into the review queue first.
  setTimeout(importFreePapers, 90 * 1000).unref();
  setInterval(importFreePapers, 60 * 60 * 1000).unref();
  setTimeout(publishDue, 60 * 1000).unref();
  setInterval(publishDue, 10 * 60 * 1000).unref();
  setInterval(() => sendSharePackEmail().catch(() => {}), 15 * 60 * 1000).unref();
}

// ---- Admin actions ----------------------------------------------------------

function setStatus(ids, from, to) {
  const stmt = db.prepare(`UPDATE library_items SET status = ?, updated_at = datetime('now') WHERE id = ? AND status IN (${from.map(() => '?').join(',')})`);
  let n = 0;
  ids.forEach((id) => (n += Number(stmt.run(to, id, ...from).changes || 0)));
  return n;
}
const approve = (ids) => setStatus(ids, ['draft'], 'approved');
const reject = (ids) => setStatus(ids, ['draft', 'approved', 'submitted', 'published', 'failed'], 'rejected');
const unpublish = (ids) => setStatus(ids, ['published'], 'approved');
function regenerate(ids) {
  const stmt = db.prepare("UPDATE library_items SET status = 'queued', attempts = 0, error = '', updated_at = datetime('now') WHERE id = ? AND source = 'ai' AND status IN ('draft', 'failed', 'rejected', 'approved')");
  let n = 0;
  ids.forEach((id) => (n += Number(stmt.run(id).changes || 0)));
  return n;
}

// ---- Teacher papers from the free generator ---------------------------------

const SUBJECT_ALIASES = [
  [/social|sst|history|geograph|civics|politic|econom/i, 'social-science'],
  [/math/i, 'maths'],
  [/physic/i, 'physics'],
  [/chem/i, 'chemistry'],
  [/bio|botany|zoology/i, 'biology'],
  [/science|evs/i, 'science']
];
function subjectKey(name, cls) {
  const hit = SUBJECT_ALIASES.find(([re]) => re.test(String(name || '')));
  if (!hit) return null;
  let key = hit[1];
  // Classes 6-10 have one Science book; 11-12 have no "Science".
  if (cls && cls <= 10 && ['physics', 'chemistry', 'biology'].includes(key)) key = 'science';
  if (cls && cls <= 8 && key === 'social-science') return null;
  return cls && !S.subjectsFor(cls).includes(key) ? null : key;
}

const STOP = new Set(['and', 'the', 'of', 'in', 'its', 'our', 'to', 'for', 'with', 'from', 'an', 'on', 'some', 'chapter', 'introduction', 'class', 'unit', 'part', 'test', 'all', 'how', 'do', 'what', 'is', 'why']);
const words = (t) => new Set(String(t || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)).map((w) => w.replace(/(ies|es|s)$/, '')));

// Best chapter for a teacher paper: { cls, subject, slug, score 0-1 } or null.
function guessChapter(cls, subject, text, minScore = 0.5) {
  const tw = words(text);
  if (!tw.size) return null;
  let best = null;
  const strong = new Set();
  const classes = cls ? [cls] : S.CLASSES;
  classes.forEach((c) =>
    S.subjectsFor(c)
      .filter((sub) => !subject || sub === subject)
      .forEach((sub) =>
        S.chaptersFor(c, sub).forEach((ch) => {
          const cw = words(ch.name);
          if (!cw.size) return;
          const hit = [...cw].filter((w) => tw.has(w)).length;
          const score = hit / cw.size;
          if (!hit) return;
          if (score >= 0.75) strong.add(`${c}|${sub}|${ch.slug}`);
          if (!best || score > best.score) best = { cls: c, subject: sub, slug: ch.slug, score };
        })
      )
  );
  if (!best || best.score < minScore) return null;
  // A paper on several chapters can't sit on one chapter page without a look.
  if (strong.size > 1) best = { ...best, score: Math.min(best.score, 0.6), several: true };
  return best;
}

function detectMedium(sections) {
  const text = sections.flatMap((s) => s.questions.map((q) => `${q.text} ${(q.options || []).join(' ')}`)).join(' ');
  const found = Object.keys(S.MEDIUMS).find((m) => scriptShare(text, m) >= 0.5);
  if (!found) return 'English';
  // Devanagari and Bengali script are shared; Hindi and Bengali are the common ones.
  return found === 'Marathi' ? 'Hindi' : found === 'Assamese' ? 'Bengali' : found;
}

// Teacher paper from the free generator → waiting for the admin. Returns the
// library id, or null when the paper is too small to be worth a page.
function submitFreePaper(freePaper, { shared = true } = {}) {
  const exists = db.prepare("SELECT id FROM library_items WHERE source = 'teacher' AND json_extract(meta_json, '$.token') = ?").get(freePaper.token);
  if (exists) {
    if (shared) db.prepare("UPDATE library_items SET meta_json = json_set(meta_json, '$.shared', 1) WHERE id = ?").run(exists.id);
    return exists.id;
  }
  const header = { ...freePaper.header, school: '' };
  const sections = JSON.parse(freePaper.sections_json);
  const total = sections.reduce((a, s) => a + s.questions.length, 0);
  if (total < 8) return null;
  const cls = parseInt(String(header.className || '').replace(/\D+/g, ''), 10) || null;
  const okCls = S.CLASSES.includes(cls) ? cls : null;
  const medium = S.MEDIUMS[header.language] ? header.language : detectMedium(sections);
  // Older free papers did not keep the typed chapters; the AI tags each question with its chapter.
  const qChapters = [...new Set(sections.flatMap((s) => s.questions.map((q) => q.chapter)).filter(Boolean))].join(', ');
  const topics = header.topics || qChapters;
  const subj = subjectKey(header.subject, okCls);
  let guess = null;
  if (subj || !header.subject) {
    // Match each typed chapter / question tag on its own; a paper that spans
    // several chapters is left for the admin to place.
    const parts = `${header.topics || ''},${qChapters}`.split(/[,;\n]+/).map((t) => t.trim()).filter(Boolean);
    const hits = parts.map((t) => guessChapter(okCls, subj, t)).filter(Boolean);
    const loose = parts.map((t) => guessChapter(okCls, subj, t, 0.3)).filter(Boolean);
    const distinct = [...new Set(loose.map((h) => `${h.cls}|${h.subject}|${h.slug}`))];
    guess = hits.sort((a, b) => b.score - a.score)[0] || null;
    if (guess && distinct.length > 1) guess = { ...guess, score: Math.min(guess.score, 0.6), several: true };
  }
  const meta = {
    token: freePaper.token,
    className: header.className || '',
    subject: header.subject || '',
    topics: String(topics).slice(0, 300),
    language: medium,
    shared: shared ? 1 : 0,
    made: freePaper.created_at || '',
    guess: guess ? `${guess.cls}|${guess.subject}|${guess.slug}` : '',
    score: guess ? Math.round(guess.score * 100) / 100 : 0,
    several: guess && guess.several ? 1 : 0
  };
  return db
    .prepare("INSERT INTO library_items (kind, cls, medium, content_json, meta_json, status, source, priority) VALUES ('paper', ?, ?, ?, ?, 'submitted', 'teacher', 4)")
    .run(okCls, medium, JSON.stringify({ header, sections }), JSON.stringify(meta)).lastInsertRowid;
}

// Copies every free generator paper still in the database (they are kept
// 30 days) into the review queue. Nothing goes live without the admin.
function importFreePapers() {
  const rows = db
    .prepare("SELECT * FROM free_papers WHERE token NOT IN (SELECT json_extract(meta_json, '$.token') FROM library_items WHERE source = 'teacher' AND json_extract(meta_json, '$.token') IS NOT NULL) ORDER BY id")
    .all();
  let added = 0;
  rows.forEach((r) => {
    try {
      if (submitFreePaper({ ...r, header: JSON.parse(r.header_json) }, { shared: false })) added += 1;
    } catch (err) {
      console.warn(`[Library] free paper ${r.token} not imported: ${err.message}`);
    }
  });
  if (added) console.log(`[Library] imported ${added} free paper(s) for review`);
  return added;
}

// Is this teacher paper on a class + subject the library has chapters for?
function coverable(item) {
  const cls = item.cls || parseInt(String((item.meta || {}).className || '').replace(/\D+/g, ''), 10) || null;
  const subject = subjectKey((item.meta || {}).subject, cls);
  return !!(cls && S.CLASSES.includes(cls) && subject) || !!(item.meta && item.meta.guess);
}

// Rejects waiting teacher papers on subjects the library doesn't have
// (Hindi, English, Accountancy …) or with no usable class.
function rejectUncoverable() {
  const rows = db.prepare("SELECT * FROM library_items WHERE status = 'submitted' AND source = 'teacher'").all().map(parse);
  const ids = rows.filter((r) => !coverable(r)).map((r) => r.id);
  return reject(ids);
}

// AI picks the chapter for teacher papers the word match couldn't place
// (mostly papers in Indian languages). Runs one paper at a time in the
// background; the admin still approves each one.
let aiMatching = { running: false, done: 0, total: 0 };
async function aiMatchOne(item) {
  const meta = item.meta || {};
  const cls = item.cls || parseInt(String(meta.className || '').replace(/\D+/g, ''), 10);
  const subject = subjectKey(meta.subject, cls);
  if (!cls || !subject) return null;
  const chapters = S.chaptersFor(cls, subject);
  const qs = (item.content.sections || []).flatMap((s) => s.questions).slice(0, 8).map((q, i) => `${i + 1}. ${String(q.text).slice(0, 200)}`).join('\n');
  const prompt = `A teacher made this Class ${cls} ${S.SUBJECTS[subject].name} question paper (it may be in an Indian language).
Typed chapters/topics: ${String(meta.topics || '').slice(0, 300) || '(none)'}
First questions:
${qs}

Which ONE chapter of this list is the paper about?
${chapters.map((c) => `${c.slug}: ${S.chapterLabel(c)}`).join('\n')}

Reply with ONLY a JSON object: {"slug": "<slug from the list, or none>", "several": true|false}
"several" is true when the questions clearly cover more than one chapter; then give the main one.`;
  const raw = await complete(prompt, { maxTokens: 120 });
  const out = extractJsonObject(raw);
  const ch = chapters.find((c) => c.slug === out.slug);
  if (!ch) return null;
  return { guess: `${cls}|${subject}|${ch.slug}`, score: out.several ? 0.6 : 0.8, several: out.several ? 1 : 0 };
}
function startAiMatching(limit = 300) {
  if (aiMatching.running) return aiMatching;
  const rows = db
    .prepare("SELECT * FROM library_items WHERE status = 'submitted' AND source = 'teacher' AND COALESCE(json_extract(meta_json, '$.guess'), '') = '' AND COALESCE(json_extract(meta_json, '$.aiTried'), 0) = 0 LIMIT ?")
    .all(limit)
    .map(parse)
    .filter(coverable);
  aiMatching = { running: true, done: 0, total: rows.length };
  (async () => {
    for (const r of rows) {
      try {
        const m = await aiMatchOne(r);
        const meta = { ...r.meta, aiTried: 1, ...(m || {}) };
        db.prepare('UPDATE library_items SET meta_json = ? WHERE id = ?').run(JSON.stringify(meta), r.id);
      } catch (e) {
        console.warn(`[Library] AI chapter match #${r.id}: ${e.message}`);
      }
      aiMatching.done += 1;
    }
    aiMatching.running = false;
    console.log(`[Library] AI chapter matching finished: ${aiMatching.done} paper(s)`);
  })();
  return aiMatching;
}
const aiMatchingState = () => aiMatching;

function submittedCounts() {
  const rows = db.prepare("SELECT * FROM library_items WHERE status = 'submitted' AND source = 'teacher'").all().map(parse);
  return {
    total: rows.length,
    sure: rows.filter((r) => r.meta.guess && r.meta.score >= 0.75).length,
    uncoverable: rows.filter((r) => !coverable(r)).length,
    unmatched: rows.filter((r) => coverable(r) && !r.meta.guess && !r.meta.aiTried).length
  };
}

// Approves every waiting teacher paper whose chapter the system is sure of.
function approveSuggested(minScore = 0.75) {
  const rows = db.prepare("SELECT id, medium, meta_json FROM library_items WHERE status = 'submitted' AND source = 'teacher'").all();
  let n = 0;
  rows.forEach((r) => {
    const meta = JSON.parse(r.meta_json || '{}');
    if (!meta.guess || meta.score < minScore) return;
    const [cls, subject, chapterSlug] = meta.guess.split('|');
    try {
      attach(r.id, { cls: parseInt(cls, 10), subject, chapterSlug, medium: r.medium });
      n += 1;
    } catch (_) {}
  });
  return n;
}

// Admin puts a teacher's paper on a chapter page (as the next "set").
function attach(id, { cls, subject, chapterSlug, medium }) {
  const item = getById(id);
  if (!item || item.source !== 'teacher') throw new Error('Not a teacher paper');
  if (!S.findChapter(cls, subject, chapterSlug)) throw new Error('Pick a chapter');
  medium = medium || item.medium || 'English';
  const last = db.prepare('SELECT MAX(variant) AS v FROM library_items WHERE kind = \'paper\' AND cls = ? AND subject = ? AND chapter_slug = ? AND medium = ? AND path IS NOT NULL').get(cls, subject, chapterSlug, medium);
  // An AI paper may still be on its way for set 1; teacher papers start at set 2.
  const variant = Math.max(2, (last.v || 0) + 1);
  const content = item.content;
  content.header = { ...content.header, className: String(cls), subject: S.SUBJECTS[subject].name };
  const path = pathFor({ kind: 'paper', cls, subject, chapter_slug: chapterSlug, medium, variant });
  db.prepare("UPDATE library_items SET cls = ?, subject = ?, chapter_slug = ?, medium = ?, variant = ?, path = ?, content_json = ?, status = 'approved', updated_at = datetime('now') WHERE id = ?").run(
    cls,
    subject,
    chapterSlug,
    medium,
    variant,
    path,
    JSON.stringify(content),
    id
  );
  return path;
}

function stats() {
  const by = {};
  db.prepare('SELECT status, kind, medium, COUNT(*) AS n FROM library_items GROUP BY 1, 2, 3').all().forEach((r) => {
    by[r.status] = by[r.status] || { total: 0 };
    by[r.status].total += r.n;
    const k = r.medium === 'English' ? r.kind : `paper (${r.medium})`;
    by[r.status][k] = (by[r.status][k] || 0) + r.n;
  });
  return {
    by,
    publishedToday: publishedToday(),
    generatedToday: generatedToday(),
    running,
    views: db.prepare('SELECT COALESCE(SUM(views), 0) AS v FROM library_items').get().v
  };
}

function list({ status, kind, cls, subject, medium, source, limit = 200 }) {
  const conds = [];
  const params = [];
  const add = (sql, v) => {
    if (v !== undefined && v !== null && v !== '') {
      conds.push(sql);
      params.push(v);
    }
  };
  add('status = ?', status);
  add('kind = ?', kind);
  add('cls = ?', cls);
  add('subject = ?', subject);
  add('medium = ?', medium);
  add('source = ?', source);
  return db
    .prepare(`SELECT id, kind, cls, subject, chapter_slug, medium, variant, path, status, source, attempts, error, views, meta_json, updated_at FROM library_items ${conds.length ? 'WHERE ' + conds.join(' AND ') : ''} ORDER BY priority, id LIMIT ?`)
    .all(...params, limit)
    .map((r) => ({ ...r, meta: JSON.parse(r.meta_json || '{}') }));
}

// ---- TestMandi practice tests for a chapter ----------------------------------
// Picks up to 3 tests from TestMandi's public catalogue (lib/network.js) that
// suit a library chapter: NEET for Class 11-12 Physics/Chemistry/Biology, JEE
// Main for Class 11-12 Maths/Physics/Chemistry, board practice tests for Class
// 10 and 12. Tests whose title or topics name the chapter come first.
const TM_CATEGORIES = (cls, subject) => {
  const out = [];
  if (cls >= 11 && ['physics', 'chemistry', 'biology'].includes(subject)) out.push('NEET');
  if (cls >= 11 && ['physics', 'chemistry', 'maths'].includes(subject)) out.push('JEE Main');
  if (cls === 10) out.push('Class 10 Boards');
  if (cls === 12) out.push('Class 12 Boards');
  return out;
};
async function testmandiTests(item, limit = 3) {
  const cats = TM_CATEGORIES(item.cls, item.subject);
  if (!cats.length) return [];
  let catalog;
  try {
    catalog = await require('./network').tmCatalog();
  } catch (_) {
    return [];
  }
  const subjName = (S.SUBJECTS[item.subject] || {}).name || '';
  const ch = S.findChapter(item.cls, item.subject, item.chapter_slug);
  const chWords = words(ch ? ch.name : '');
  const slugOf = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
  return (catalog.tests || [])
    .filter((t) => cats.includes(t.category))
    .map((t) => {
      const hay = words(`${t.title} ${(t.topics || []).join(' ')}`);
      const chapterHit = [...chWords].filter((w) => hay.has(w)).length / (chWords.size || 1);
      const subjectHit = new RegExp(`\\b${subjName}\\b`, 'i').test(t.title) ? 1 : 0;
      return { t, score: chapterHit * 3 + subjectHit + (t.price === 0 ? 0.5 : 0) };
    })
    .filter((x) => x.score >= 1)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ t }) => ({
      title: t.title,
      category: t.category,
      price: t.price,
      questions: t.questionCount,
      minutes: t.duration,
      url: `https://testmandi.in/tests/${t.id}/${slugOf(t.title)}?utm_source=classcoach&utm_medium=library&utm_campaign=${item.cls}-${item.subject}`
    }));
}

// ---- Share pack: ready messages for teacher WhatsApp / Telegram / Facebook groups

// Pages published in the last `hours`, grouped into one message per medium.
function sharePack(hours = 24, base) {
  base = base || process.env.SITE_ORIGIN || 'https://www.classcoach.in';
  const rows = db
    .prepare(`SELECT * FROM library_items WHERE status = 'published' AND published_at > datetime('now', ?) ORDER BY medium, CASE kind WHEN 'paper' THEN 0 WHEN 'mcq' THEN 1 ELSE 2 END, cls DESC, subject, id`)
    .all(`-${hours} hours`)
    .map(parse);
  const groups = {};
  rows.forEach((r) => (groups[r.medium] = groups[r.medium] || []).push(r));
  return Object.keys(groups).map((medium) => {
    const items = groups[medium].slice(0, 10);
    const line = (r, src) => {
      const d = describe(r);
      const what = { paper: 'question paper + answer key', mcq: 'MCQs with answers', worksheet: 'worksheet with answers' }[r.kind];
      return `• Class ${r.cls} ${d.subj.name}, ${d.chLabel}: ${what}\n  ${base}${r.path}?utm_source=${src}&utm_medium=group`;
    };
    const head = medium === 'English' ? '📚 Free for teachers: new chapter-wise papers (print or use as an online test)' : `📚 Free ${medium} medium question papers with answer keys`;
    const msg = (src) => [head, '', ...items.map((r) => line(r, src)), '', `All classes & chapters: ${base}/question-papers${medium === 'English' ? '' : '/' + mediumSlug(medium)}`].join('\n');
    return { medium, count: groups[medium].length, whatsapp: msg('whatsapp'), telegram: msg('telegram'), facebook: msg('facebook') };
  });
}

// Morning email (8 am IST) to the owner with yesterday's share pack, so the
// assistant can paste it into teacher groups.
async function sendSharePackEmail() {
  const mailer = require('./mailer');
  const to = process.env.ADMIN_NOTIFY_EMAIL;
  if (!to || !mailer.isConfigured()) return;
  const ist = new Date(Date.now() + 330 * 60 * 1000);
  const today = ist.toISOString().slice(0, 10);
  if (ist.getUTCHours() < 8) return;
  const last = db.prepare("SELECT value FROM app_meta WHERE key = 'library_sharepack_sent'").get();
  if (last && last.value === today) return;
  db.prepare("INSERT INTO app_meta (key, value) VALUES ('library_sharepack_sent', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(today);
  const pack = sharePack(24);
  if (!pack.length) return;
  const base = process.env.SITE_ORIGIN || 'https://www.classcoach.in';
  const text = [
    `Today's ClassCoach share pack: ${pack.reduce((a, p) => a + p.count, 0)} new free pages went live in the last 24 hours.`,
    'Paste each message into teacher WhatsApp groups, Telegram groups and Facebook teacher groups (one message per group a day is plenty).',
    `One-tap share buttons: ${base}/admin/library/share`,
    '',
    ...pack.flatMap((p) => [`===== ${p.medium} groups =====`, p.whatsapp, ''])
  ].join('\n');
  await mailer.sendPlainEmail({ to, subject: `ClassCoach: ${pack.length > 1 ? pack.length + ' share messages' : 'share message'} for teacher groups (${today})`, text }).catch((e) => console.warn('[Library] share pack email failed:', e.message));
}

// ---- Sitemap -----------------------------------------------------------------

function sitemapUrls(base) {
  base = base || process.env.SITE_ORIGIN || 'https://www.classcoach.in';
  const urls = [];
  const items = db.prepare("SELECT cls, subject, medium, path, published_at FROM library_items WHERE status = 'published' ORDER BY priority, id").all();
  if (!items.length) return urls;
  urls.push({ loc: `${base}/question-papers`, freq: 'daily', pri: '0.9' });
  const hubs = new Set();
  items.forEach((i) => {
    const b = basePath(i.medium);
    if (i.medium !== 'English') hubs.add(b);
    hubs.add(`${b}/class-${i.cls}`);
    hubs.add(`${b}/class-${i.cls}/${i.subject}`);
  });
  hubs.forEach((h) => urls.push({ loc: `${base}${h}`, freq: 'weekly', pri: '0.8' }));
  items.forEach((i) => urls.push({ loc: `${base}${i.path}`, lastmod: String(i.published_at || '').slice(0, 10), pri: '0.7' }));
  return urls;
}

module.exports = {
  KINDS,
  KIND_LABEL,
  setting,
  setSetting,
  mediumSlug,
  mediumFromSlug,
  basePath,
  pathFor,
  getById,
  getPublished,
  countView,
  chapterItems,
  publishedIndex,
  publishedCount,
  mediumsWithContent,
  recent,
  describe,
  generate,
  queue,
  start,
  tick,
  publish,
  publishDue,
  setOnPublish,
  approve,
  reject,
  unpublish,
  regenerate,
  submitFreePaper,
  importFreePapers,
  approveSuggested,
  rejectUncoverable,
  startAiMatching,
  aiMatchingState,
  submittedCounts,
  coverable,
  guessChapter,
  attach,
  stats,
  list,
  sitemapUrls,
  sharePack,
  testmandiTests,
  sendSharePackEmail
};
