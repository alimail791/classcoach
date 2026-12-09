// One-time blog imports shipped with the code (data/blog-imports/<batch>/),
// for when the admin can't upload article files from their phone. Each batch
// runs once (recorded in app_meta), so deleting one of its posts later won't
// bring it back. Files use the same format as the admin bulk import:
// a POST SETTINGS comment + <article> with an <h1>.
const fs = require('fs');
const path = require('path');
const db = require('./db');
const { sanitizeHtml, slugify } = require('./blogHtml');

const BATCHES = [
  // First US posts: one a day from 1 Dec 2026, 9:00 India time.
  { dir: 'us-2026-12', start: '2026-12-01T03:30:00.000Z', everyDays: 1 }
];

function parse(text) {
  const settings = {};
  const m = text.match(/POST SETTINGS[\s\S]*?-->/);
  if (m) {
    m[0].split('\n').forEach((line) => {
      const kv = line.match(/^\s*([A-Za-z ]+):\s*(.+?)\s*$/);
      if (kv) settings[kv[1].trim().toLowerCase()] = kv[2];
    });
  }
  const art = (text.match(/<article>([\s\S]*)<\/article>/) || [null, ''])[1];
  const h1 = art.match(/<h1[^>]*>([\s\S]*?)<\/h1>/);
  const title = settings.title || (h1 ? h1[1].replace(/<[^>]+>/g, '').trim() : '');
  return {
    title,
    slug: slugify(settings['url slug'] || title),
    meta: settings['meta description'] || '',
    bodyHtml: sanitizeHtml(art.replace(/<h1[^>]*>[\s\S]*?<\/h1>/, '').trim())
  };
}

// Slugs of posts written for US readers (homeschool parents, US tutors), so
// Indian listings (blog index, related posts, teacher roundup emails) skip them.
let usSlugCache = null;
function usSlugs() {
  if (usSlugCache) return usSlugCache;
  try {
    const dir = path.join(__dirname, '..', 'data', 'blog-imports', 'us-2026-12');
    usSlugCache = new Set(fs.readdirSync(dir).filter((f) => f.endsWith('.html')).map((f) => parse(fs.readFileSync(path.join(dir, f), 'utf8')).slug));
  } catch (_) {
    usSlugCache = new Set();
  }
  return usSlugCache;
}

function runBlogImports() {
  for (const batch of BATCHES) {
    const key = `blog_import:${batch.dir}`;
    try {
      if (db.prepare('SELECT value FROM app_meta WHERE key = ?').get(key)) continue;
      const dir = path.join(__dirname, '..', 'data', 'blog-imports', batch.dir);
      const files = fs.readdirSync(dir).filter((f) => f.endsWith('.html')).sort();
      const insert = db.prepare(
        `INSERT INTO blog_posts (title, slug, meta_description, cover_image_url, body_html, status, published_at)
         VALUES (?, ?, ?, '', ?, 'scheduled', ?)`
      );
      let n = 0;
      for (const f of files) {
        const p = parse(fs.readFileSync(path.join(dir, f), 'utf8'));
        if (!p.title || !p.bodyHtml) continue;
        if (db.prepare('SELECT id FROM blog_posts WHERE slug = ?').get(p.slug)) continue;
        const when = new Date(Date.parse(batch.start) + n * batch.everyDays * 86400000).toISOString();
        insert.run(p.title, p.slug, p.meta, p.bodyHtml, when);
        n += 1;
      }
      db.prepare('INSERT INTO app_meta (key, value) VALUES (?, ?)').run(key, new Date().toISOString());
      console.log(`[blog import] ${batch.dir}: scheduled ${n} post(s)`);
    } catch (err) {
      console.error(`[blog import] ${batch.dir} failed:`, err.message);
    }
  }
}

// One-time: add a link to the US tutoring page (/us-tutoring) at the end of
// the US posts that were already imported before the link was in the files.
const US_TUTORING_CTA = {
  'free-ai-quiz-generator-for-homeschool': 'parent',
  'how-to-track-homeschool-progress': 'parent',
  'ai-grading-tool-for-private-tutors': 'tutor',
  'parent-progress-reports-for-tutors': 'tutor'
};
const CTA_HTML = {
  parent:
    '<p><strong>Prefer a teacher to handle it?</strong> ClassCoach Tutors offers live 1-on-1 online tutoring in Math, SAT/ACT and AP science for Grades 3–12, with weekly progress reports. <a href="/us-tutoring">Book a free 30-minute trial class</a>.</p>',
  tutor: '<p><em>Are you a parent looking for a tutor? See <a href="/us-tutoring">ClassCoach Tutors</a> for live 1-on-1 online tutoring with a free trial class.</em></p>'
};

function addUsTutoringLinks() {
  const key = 'blog_cta:us-tutoring';
  try {
    if (db.prepare('SELECT value FROM app_meta WHERE key = ?').get(key)) return;
    const get = db.prepare('SELECT id, body_html FROM blog_posts WHERE slug = ?');
    const upd = db.prepare('UPDATE blog_posts SET body_html = ? WHERE id = ?');
    let n = 0;
    for (const [slug, kind] of Object.entries(US_TUTORING_CTA)) {
      const post = get.get(slug);
      if (!post || String(post.body_html).includes('/us-tutoring')) continue;
      upd.run(String(post.body_html).trimEnd() + '\n\n' + CTA_HTML[kind], post.id);
      n += 1;
    }
    db.prepare('INSERT INTO app_meta (key, value) VALUES (?, ?)').run(key, new Date().toISOString());
    console.log(`[blog] added /us-tutoring link to ${n} post(s)`);
  } catch (err) {
    console.error('[blog] adding /us-tutoring links failed:', err.message);
  }
}

module.exports = { runBlogImports, addUsTutoringLinks, usSlugs };
