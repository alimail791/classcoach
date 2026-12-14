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
    meta: 'How to create an online test for students in 5 steps: write or generate the questions, set marks and time, send it to students on WhatsApp, and get MCQs graded automatically. Free for 7 days on ClassCoach.',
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
<p>You can do all five in ClassCoach's <a href="/online-test-maker">online test maker</a>, free for your first 7 days. Need a paper test instead? Use the <a href="/free-question-paper-generator">free question paper generator</a> (no login) and a printable <a href="/free-omr-sheet-generator">OMR answer sheet</a>.</p>
</div>`
  },
  // Search Console (22 Nov–7 Dec 2026): these posts were shown 45–124 times at
  // positions 7–8 but clicked 1–2 times. Titles now lead with what the searcher
  // gets (free, answer key, steps), and a quick answer opens each post.
  {
    key: 'blog_update:how-to-generate-question-papers-using-ai:2026-12-09',
    slug: 'how-to-generate-question-papers-using-ai',
    title: 'How to Generate a Question Paper Using AI (Free, with Answer Key)',
    meta: 'Generate a question paper with AI in about a minute: pick the class, subject and chapters, choose MCQ, short and long answers, and print it with an answer key. Free, no login, in English and 12 Indian languages.',
    prepend: `
<div class="quick-answer">
<p><strong>Quick answer: how to generate a question paper using AI</strong></p>
<ol>
<li>Open the <a href="/free-question-paper-generator">free AI question paper generator</a> (no login).</li>
<li>Type the class, subject and chapters, and pick the language.</li>
<li>Choose how many MCQs, short answers and long answers you want, and the time.</li>
<li>Press the button: the paper is ready in about a minute, with a separate answer key and marking points.</li>
<li>Check every question, then print it or save it as a PDF.</li>
</ol>
<p>Want a ready-made one instead? See the <a href="/question-papers">free chapter-wise question papers with answers</a> for Class 6 to 12.</p>
</div>`
  },
  {
    key: 'blog_update:how-to-create-mcq-questions-using-ai:2026-12-09',
    slug: 'how-to-create-mcq-questions-using-ai',
    title: 'How to Create MCQ Questions Using AI (Free Tool, Step by Step)',
    meta: 'Create MCQs with AI from any chapter, syllabus or PDF: 4 options each, answer key included, then check them and give them as a self-marking online test or print them. Step-by-step guide with a free tool.',
    prepend: `
<div class="quick-answer">
<p><strong>Quick answer: how to create MCQs using AI</strong></p>
<ol>
<li>Give the AI the chapter: type the chapter names, or upload a PDF or a photo of the textbook page.</li>
<li>Say how many MCQs you want and the difficulty mix.</li>
<li>Check each question and its correct option, and fix anything that is wrong. AI makes mistakes.</li>
<li>Print them, or give them as an online test that marks itself.</li>
</ol>
<p>To try it free without signing up, use the <a href="/free-question-paper-generator">free AI question paper generator</a>, or see ready-made <a href="/question-papers">chapter-wise MCQs with answers</a>.</p>
</div>`
  },
  {
    key: 'blog_update:how-to-prepare-class-10-question-papers:2026-12-09',
    slug: 'how-to-prepare-class-10-question-papers',
    title: 'How to Prepare a Class 10 Question Paper: Blueprint, Marks Pattern and Free Papers',
    meta: 'How to set a Class 10 question paper step by step: follow the board pattern, make a blueprint, mix difficulty, write the answer key and make sets. Plus free chapter-wise Class 10 papers with answers.',
    prepend: `
<div class="quick-answer">
<p><strong>Quick answer: how to prepare a Class 10 question paper</strong></p>
<ol>
<li>Follow your board's pattern: sections, question types and total marks.</li>
<li>Make a blueprint: how many marks each chapter gets, and an easy/medium/hard mix.</li>
<li>Write the questions, or draft them with the <a href="/free-question-paper-generator">free AI generator</a> and check them.</li>
<li>Write the answer key and marking points.</li>
<li>Make 2 to 4 sets with the order shuffled to stop copying, and check the paper like an examiner.</li>
</ol>
<p>Short on time? Use the free <a href="/question-papers/class-10">Class 10 chapter-wise question papers with answers</a>.</p>
</div>`
  },
  {
    key: 'blog_update:sell-notes-and-tests-online:2026-12-09',
    slug: 'sell-notes-and-tests-online',
    title: 'How to Sell Notes and Tests Online in India: Where to Sell and How to Price',
    meta: 'Teachers and tutors: how to sell your notes, question papers and tests online in India. Which material sells, where to sell it, how to price it and how to package it, with first steps for this week.'
  },
  {
    key: 'blog_update:automatic-answer-sheet-evaluation-using-ai:2026-12-09',
    slug: 'automatic-answer-sheet-evaluation-using-ai',
    title: 'Automatic Answer Sheet Evaluation Using AI: Check Tests and OMR Sheets in Minutes',
    meta: 'How AI checks answer sheets: MCQs marked the moment students submit, OMR sheets checked with your phone camera, and suggested marks for long answers that the teacher approves. What it can and cannot do.'
  },
  // Search Console (15 Nov–12 Dec 2026): shown for "how to generate quiz reports for
  // parents" and "math program that sends parents a progress report after each class"
  // at positions 4–6, with no clicks. Title uses those words; a quick answer opens it.
  {
    key: 'blog_update:parent-progress-reports-for-tutors:2026-12-14',
    slug: 'parent-progress-reports-for-tutors',
    title: 'How to Make Quiz and Progress Reports for Parents (After Every Class, No Spreadsheets)',
    meta: 'How tutors and coaching classes can send parents a progress report after every class or test: give a short quiz, let it mark itself, and share the chapter-wise report on WhatsApp. What to include, with a free tool.',
    prepend: `
<div class="quick-answer">
<p><strong>Quick answer: how to generate quiz reports for parents</strong></p>
<ol>
<li><strong>Give a short quiz</strong> at the end of the class or week (5–10 MCQs on what you taught).</li>
<li><strong>Let it mark itself:</strong> in ClassCoach, MCQ answers are marked the moment each student submits.</li>
<li><strong>The report builds itself:</strong> score, plus strong and weak chapters, added to the student's running record. No spreadsheet.</li>
<li><strong>Add one line of your own</strong> (what to practise next) and share it with the parent on WhatsApp, by email or through their own parent login.</li>
</ol>
<p>See how it looks: <a href="/progress-reports-for-parents">chapter-wise progress reports for parents</a>, free for your first 7 days.</p>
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
