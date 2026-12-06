// One-time edits to blog posts already in the database (posts were imported from the
// admin, so their text isn't in the repo). Each update runs once (recorded in app_meta),
// so a later edit in /admin/blog is never overwritten.
const db = require('./db');
const { sanitizeHtml } = require('./blogHtml');

const UPDATES = [
  {
    // Search Console (27 Nov–3 Dec 2026): "how to create online test for students" showed
    // this post at position ~10.8 with no clicks. Answer the question at the top, in the
    // searcher's words, and link the online test maker and free tools from the article.
    key: 'blog_update:create-online-test-for-students:2026-12-06',
    slug: 'create-online-test-for-students',
    title: 'How to Create an Online Test for Students (Free, Step by Step)',
    meta: 'How to create an online test for students in 5 steps: write or generate the questions, set marks and time, send it to students on WhatsApp, and get MCQs graded automatically. Free for 1 month on ClassCoach.',
    prepend: `
<div class="quick-answer">
<p><strong>Quick answer: how to create an online test for students</strong></p>
<ol>
<li><strong>Pick the chapter and question types</strong> (MCQ, fill in the blank, short or long answer).</li>
<li><strong>Write the questions or let AI draft them</strong> from your syllabus or a PDF, then check and edit them.</li>
<li><strong>Set the marks and time limit</strong> for the test.</li>
<li><strong>Add your students and send them the link</strong> on WhatsApp (import a class list in one go). They take the test on their own phones, no app to install.</li>
<li><strong>See the results:</strong> MCQ and fill-in-the-blank answers are marked the moment each student submits; you mark written answers on one screen.</li>
</ol>
<p>You can do all five in ClassCoach's <a href="/online-test-maker">online test maker</a>, free for your first month. Need a paper test instead? Use the <a href="/free-question-paper-generator">free question paper generator</a> (no login) and a printable <a href="/free-omr-sheet-generator">OMR answer sheet</a>.</p>
</div>`
  }
];

function runBlogPostUpdates() {
  for (const u of UPDATES) {
    try {
      if (db.prepare('SELECT value FROM app_meta WHERE key = ?').get(u.key)) continue;
      const post = db.prepare('SELECT id, body_html FROM blog_posts WHERE slug = ?').get(u.slug);
      if (!post) continue; // not imported (yet): try again on the next start
      const body = u.prepend && !String(post.body_html).includes('class="quick-answer"')
        ? sanitizeHtml(u.prepend.trim()) + '\n' + post.body_html
        : post.body_html;
      db.prepare("UPDATE blog_posts SET title = ?, meta_description = ?, body_html = ?, updated_at = datetime('now') WHERE id = ?")
        .run(u.title, u.meta, body, post.id);
      db.prepare('INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)').run(u.key, new Date().toISOString());
      console.log(`[Blog] updated "${u.slug}"`);
    } catch (e) {
      console.error(`[Blog] update of "${u.slug}" failed:`, e.message);
    }
  }
}

module.exports = { runBlogPostUpdates };
