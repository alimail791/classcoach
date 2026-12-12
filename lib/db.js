const path = require('path');
const { DatabaseSync } = require('node:sqlite');

// On Railway (or any host with an ephemeral filesystem), set DB_PATH to a
// file on a mounted Volume — e.g. /data/classcoach.sqlite — so the
// database survives redeploys. Without it, this falls back to the same
// local file next to the code as always, so local dev is unaffected.
const dbPath = process.env.DB_PATH || path.join(__dirname, '..', 'classcoach.sqlite');
const db = new DatabaseSync(dbPath);
db.exec('PRAGMA journal_mode = WAL');
db.exec('PRAGMA foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS teachers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT NOT NULL DEFAULT '',
  password_hash TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  plan TEXT NOT NULL DEFAULT 'free',
  max_students INTEGER NOT NULL DEFAULT 50,
  ai_limit_monthly INTEGER NOT NULL DEFAULT 20,
  email_verified INTEGER NOT NULL DEFAULT 0,
  email_verify_token TEXT,
  password_reset_token TEXT,
  password_reset_expires TEXT,
  referral_code TEXT UNIQUE,
  referred_by_teacher_id INTEGER REFERENCES teachers(id) ON DELETE SET NULL,
  referral_rewards_granted INTEGER NOT NULL DEFAULT 0,
  has_purchased INTEGER NOT NULL DEFAULT 0,
  last_expiry_notified_for TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS batches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  teacher_id INTEGER NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  subject TEXT NOT NULL DEFAULT '',
  join_code TEXT UNIQUE,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS students (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  batch_id INTEGER NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  roll_no TEXT NOT NULL,
  pin TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  parent_name TEXT NOT NULL DEFAULT '',
  parent_phone TEXT NOT NULL DEFAULT '',
  parent_contact TEXT NOT NULL DEFAULT '',
  digest_opt_in INTEGER NOT NULL DEFAULT 1,
  last_digest_sent_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(batch_id, roll_no)
);

CREATE TABLE IF NOT EXISTS tests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  teacher_id INTEGER NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  batch_id INTEGER NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  chapter TEXT NOT NULL DEFAULT '',
  duration_minutes INTEGER NOT NULL DEFAULT 30,
  status TEXT NOT NULL DEFAULT 'draft', -- draft | published | closed
  scheduled_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- type: 'mcq' (auto-graded) or 'descriptive' (teacher grades manually).
-- Descriptive questions store options_json = '[]' and correct_index = -1 (unused sentinel).
CREATE TABLE IF NOT EXISTS questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  test_id INTEGER NOT NULL REFERENCES tests(id) ON DELETE CASCADE,
  type TEXT NOT NULL DEFAULT 'mcq',
  text TEXT NOT NULL,
  options_json TEXT NOT NULL,
  correct_index INTEGER NOT NULL,
  max_marks INTEGER NOT NULL DEFAULT 1,
  chapter TEXT NOT NULL DEFAULT '',
  position INTEGER NOT NULL DEFAULT 0
);

-- status: 'graded' (fully scored — true the instant a test has only MCQs)
-- or 'pending' (has descriptive answers awaiting the teacher's marks).
CREATE TABLE IF NOT EXISTS attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  test_id INTEGER NOT NULL REFERENCES tests(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  score INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'graded',
  submitted_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(test_id, student_id)
);

CREATE TABLE IF NOT EXISTS answers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  attempt_id INTEGER NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
  question_id INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  selected_index INTEGER,
  text_answer TEXT,
  marks_awarded INTEGER
);

CREATE TABLE IF NOT EXISTS report_tokens (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  test_id INTEGER NOT NULL REFERENCES tests(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE,
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(test_id, student_id)
);

-- month: "YYYY-MM". Monthly AI CREDITS spent (see lib/credits.js) so a
-- teacher's monthly allowance can be enforced.
CREATE TABLE IF NOT EXISTS ai_usage (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  teacher_id INTEGER NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  month TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  UNIQUE(teacher_id, month)
);

-- type: 'slides', 'notes' or 'lesson' (a lesson plan; same shape as notes, never shared with students). content_json holds a structured outline:
-- slides -> [{ "title": "...", "bullets": ["...", "..."] }, ...]
-- notes  -> [{ "heading": "...", "body": "..." }, ...]
CREATE TABLE IF NOT EXISTS materials (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  teacher_id INTEGER NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  batch_id INTEGER NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
  type TEXT NOT NULL DEFAULT 'slides',
  title TEXT NOT NULL,
  chapter TEXT NOT NULL DEFAULT '',
  content_json TEXT NOT NULL DEFAULT '[]',
  shared INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- One row per class session taken on a given date for a batch.
CREATE TABLE IF NOT EXISTS attendance_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  batch_id INTEGER NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
  session_date TEXT NOT NULL, -- "YYYY-MM-DD"
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(batch_id, session_date)
);

CREATE TABLE IF NOT EXISTS attendance_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id INTEGER NOT NULL REFERENCES attendance_sessions(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  present INTEGER NOT NULL DEFAULT 1,
  UNIQUE(session_id, student_id)
);

CREATE TABLE IF NOT EXISTS homework (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  teacher_id INTEGER NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  batch_id INTEGER NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  chapter TEXT NOT NULL DEFAULT '',
  due_date TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS homework_completion (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  homework_id INTEGER NOT NULL REFERENCES homework(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  completed INTEGER NOT NULL DEFAULT 0,
  UNIQUE(homework_id, student_id)
);

-- recipient_type: 'teacher' | 'student' | 'parent' (parent notifications
-- are keyed by student_id, same as the student's own row, since parent
-- login is already 1:1 with a student record).
CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  recipient_type TEXT NOT NULL,
  recipient_id INTEGER NOT NULL,
  sender_label TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  read_at TEXT
);

-- Lets a teacher send a student a one-tap WhatsApp login link instead of
-- them typing a roll number + PIN — removes the single biggest friction
-- point for students/parents who've never used a login-based tool before.
-- expires_at bounds how long a leaked link stays useful; used_at is
-- informational only (a link can be tapped more than once while valid,
-- since a student may reasonably want to return to a test's page again).
CREATE TABLE IF NOT EXISTS magic_link_tokens (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  token TEXT NOT NULL UNIQUE,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  redirect_path TEXT NOT NULL DEFAULT '/student/dashboard',
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Marketing leads for the broadcast script (scripts/broadcast.js) — kept
-- in the same database as everything else so unsubscribes are enforced
-- consistently and re-running the script never double-sends.
-- status: 'pending' | 'sent' | 'failed' | 'unsubscribed'.
CREATE TABLE IF NOT EXISTS email_leads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  sent_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Backs the custom express-session store (lib/sessionStore.js), so
-- logins survive app restarts/redeploys instead of using express-session's
-- default in-memory store, which forgets everyone on every restart and
-- was never meant for anything beyond local development.
CREATE TABLE IF NOT EXISTS sessions (
  sid TEXT PRIMARY KEY,
  session TEXT NOT NULL,
  expires INTEGER NOT NULL
);

-- Links a generated practice-set material to the one student it was
-- made for, so it can show up on just their dashboard rather than the
-- whole class's shared materials list.
CREATE TABLE IF NOT EXISTS practice_recommendations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  material_id INTEGER NOT NULL REFERENCES materials(id) ON DELETE CASCADE,
  chapter TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- amount is in paise (smallest INR unit), matching what Razorpay expects/returns.
-- status: 'created' (order made, not yet paid) | 'paid' | 'failed'.
CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  teacher_id INTEGER NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  plan_id TEXT NOT NULL,
  amount INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'INR',
  razorpay_order_id TEXT NOT NULL UNIQUE,
  razorpay_payment_id TEXT,
  status TEXT NOT NULL DEFAULT 'created',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`);

// --- Lightweight migrations for databases created before a column existed ---
function ensureColumn(table, column, definition) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
  if (!cols.includes(column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}
// Tutor directory listing (www.classcoach.in/tutors, see lib/directory.js)
ensureColumn('teachers', 'dir_listed', "INTEGER NOT NULL DEFAULT 0");
ensureColumn('teachers', 'dir_slug', "TEXT NOT NULL DEFAULT ''");
ensureColumn('teachers', 'dir_kind', "TEXT NOT NULL DEFAULT 'tutor'");
ensureColumn('teachers', 'dir_display_name', "TEXT NOT NULL DEFAULT ''");
ensureColumn('teachers', 'dir_city', "TEXT NOT NULL DEFAULT ''");
ensureColumn('teachers', 'dir_city_slug', "TEXT NOT NULL DEFAULT ''");
ensureColumn('teachers', 'dir_area', "TEXT NOT NULL DEFAULT ''");
ensureColumn('teachers', 'dir_subjects', "TEXT NOT NULL DEFAULT ''");
ensureColumn('teachers', 'dir_classes', "TEXT NOT NULL DEFAULT ''");
ensureColumn('teachers', 'dir_mode', "TEXT NOT NULL DEFAULT ''");
ensureColumn('teachers', 'dir_about', "TEXT NOT NULL DEFAULT ''");
ensureColumn('teachers', 'dir_neet', "INTEGER NOT NULL DEFAULT 0");
ensureColumn('teachers', 'dir_whatsapp', "INTEGER NOT NULL DEFAULT 0");
ensureColumn('teachers', 'dir_views', "INTEGER NOT NULL DEFAULT 0");
ensureColumn('teachers', 'dir_updated_at', "TEXT");
ensureColumn('tests', 'embed_token', 'TEXT');
db.exec(`CREATE TABLE IF NOT EXISTS widget_views (
  key TEXT NOT NULL,       -- 'join:<batch id>', 'quiz:<test id>', 'qotd'
  day TEXT NOT NULL,       -- YYYY-MM-DD
  views INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (key, day)
)`);
ensureColumn('teachers', 'yneet_partner_code', "TEXT NOT NULL DEFAULT ''");
ensureColumn('students', 'parent_name', "TEXT NOT NULL DEFAULT ''");
ensureColumn('students', 'parent_contact', "TEXT NOT NULL DEFAULT ''");
ensureColumn('students', 'parent_pin', "TEXT NOT NULL DEFAULT ''");
ensureColumn('questions', 'type', "TEXT NOT NULL DEFAULT 'mcq'");
ensureColumn('questions', 'max_marks', "INTEGER NOT NULL DEFAULT 1");
ensureColumn('attempts', 'status', "TEXT NOT NULL DEFAULT 'graded'");
ensureColumn('answers', 'text_answer', 'TEXT');
ensureColumn('answers', 'marks_awarded', 'INTEGER');
ensureColumn('teachers', 'active', 'INTEGER NOT NULL DEFAULT 1');
ensureColumn('teachers', 'plan', "TEXT NOT NULL DEFAULT 'free'");
ensureColumn('teachers', 'max_students', 'INTEGER NOT NULL DEFAULT 50');
ensureColumn('teachers', 'ai_limit_monthly', 'INTEGER NOT NULL DEFAULT 20');
ensureColumn('teachers', 'plan_expires_at', 'TEXT');
ensureColumn('teachers', 'phone', "TEXT NOT NULL DEFAULT ''");
ensureColumn('teachers', 'email_verified', 'INTEGER NOT NULL DEFAULT 0');
ensureColumn('teachers', 'email_verify_token', 'TEXT');
ensureColumn('teachers', 'password_reset_token', 'TEXT');
ensureColumn('teachers', 'password_reset_expires', 'TEXT');
ensureColumn('students', 'phone', "TEXT NOT NULL DEFAULT ''");
ensureColumn('tests', 'scheduled_at', 'TEXT');
ensureColumn('teachers', 'referral_code', 'TEXT');
ensureColumn('teachers', 'referred_by_teacher_id', 'INTEGER');
ensureColumn('teachers', 'referral_rewards_granted', 'INTEGER NOT NULL DEFAULT 0');
ensureColumn('teachers', 'has_purchased', 'INTEGER NOT NULL DEFAULT 0');
ensureColumn('teachers', 'last_expiry_notified_for', 'TEXT');
ensureColumn('batches', 'join_code', 'TEXT');
ensureColumn('students', 'digest_opt_in', 'INTEGER NOT NULL DEFAULT 1');
ensureColumn('students', 'last_digest_sent_at', 'TEXT');
ensureColumn('students', 'parent_phone', "TEXT NOT NULL DEFAULT ''");
// OTP-based signup verification. New column defaults to 1 ("verified")
// so every teacher who signed up before this feature existed keeps their
// existing access — only brand-new signups are inserted with this set to
// 0, gating them behind /verify-otp until they enter the code. Reused for
// later email-change re-verification in Settings too (that path checks
// email_verified instead, so it never re-triggers the hard signup gate).
ensureColumn('teachers', 'signup_verified', 'INTEGER NOT NULL DEFAULT 1');
ensureColumn('teachers', 'email_otp', 'TEXT');
ensureColumn('teachers', 'email_otp_expires', 'TEXT');
// Wrong guesses on the current code; 5 wrong cancels it so a 6-digit code
// can't be brute-forced within its 10 minutes.
ensureColumn('teachers', 'email_otp_attempts', 'INTEGER NOT NULL DEFAULT 0');
ensureColumn('teachers', 'last_active_at', 'TEXT');
// Set when the teacher confirms their number on WhatsApp (taps "Verify my number" or messages the bot
// from it). Cleared when they change the phone number in Settings.
ensureColumn('teachers', 'phone_verified', 'INTEGER NOT NULL DEFAULT 0');
ensureColumn('teachers', 'last_inactivity_email_at', 'TEXT');
ensureColumn('teachers', 'last_referral_popup_on', 'TEXT');
ensureColumn('teachers', 'exam_track', "TEXT NOT NULL DEFAULT 'general'");
// One active login per teacher account: a fresh login replaces this token,
// which signs any older session out (see requireTeacher in lib/auth.js).
ensureColumn('teachers', 'session_token', 'TEXT');
// 1 = teacher unsubscribed from the weekly blog roundup (lib/blogRoundup.js).
ensureColumn('teachers', 'blog_emails_opt_out', 'INTEGER NOT NULL DEFAULT 0');

// Ready-made NEET question bank (loaded from data/neet_bank.json by lib/bank.js).
db.exec(`
CREATE TABLE IF NOT EXISTS bank_questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source_key TEXT UNIQUE,
  subject TEXT NOT NULL,
  chapter TEXT NOT NULL,
  topic TEXT NOT NULL DEFAULT '',
  class_level TEXT NOT NULL DEFAULT '',
  difficulty TEXT NOT NULL DEFAULT 'medium',
  text TEXT NOT NULL,
  options_json TEXT NOT NULL,
  correct_index INTEGER NOT NULL,
  explanation TEXT NOT NULL DEFAULT '',
  is_pyq INTEGER NOT NULL DEFAULT 0,
  pyq_years TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_bank_subject_chapter ON bank_questions(subject, chapter);
`);
// Live quiz (Kahoot-style) results. The game itself runs in memory
// (lib/live.js); a row is written here when the teacher ends the game.
// questions_json is a snapshot so results stay readable if the source test
// is edited later. detail_json per player: [{ c: chosenIndex|null, ok, pts }].
db.exec(`
CREATE TABLE IF NOT EXISTS live_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  teacher_id INTEGER NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  batch_id INTEGER REFERENCES batches(id) ON DELETE SET NULL,
  pin TEXT NOT NULL,
  title TEXT NOT NULL,
  questions_json TEXT NOT NULL DEFAULT '[]',
  player_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS live_players (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id INTEGER NOT NULL REFERENCES live_sessions(id) ON DELETE CASCADE,
  student_id INTEGER REFERENCES students(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  score INTEGER NOT NULL DEFAULT 0,
  correct INTEGER NOT NULL DEFAULT 0,
  rank INTEGER NOT NULL DEFAULT 0,
  detail_json TEXT NOT NULL DEFAULT '[]'
);
CREATE INDEX IF NOT EXISTS idx_live_sessions_teacher ON live_sessions(teacher_id);
CREATE INDEX IF NOT EXISTS idx_live_players_session ON live_players(session_id);
`);

// One-time grace for teachers who existed before activity tracking: treat
// them as active "now" so the 5-day inactivity email doesn't blast everyone
// the moment this ships.
db.exec("UPDATE teachers SET last_active_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE last_active_at IS NULL");

// Backfill a join code for any batch created before this feature existed.
const needsJoinCode = db.prepare('SELECT id FROM batches WHERE join_code IS NULL').all();
if (needsJoinCode.length) {
  const setJoinCode = db.prepare('UPDATE batches SET join_code = ? WHERE id = ?');
  needsJoinCode.forEach((b) => {
    setJoinCode.run(Math.random().toString(36).slice(2, 8).toUpperCase(), b.id);
  });
}

// Backfill a referral code for any teacher created before this feature existed.
const needsReferralCode = db.prepare('SELECT id, name FROM teachers WHERE referral_code IS NULL').all();
if (needsReferralCode.length) {
  const setCode = db.prepare('UPDATE teachers SET referral_code = ? WHERE id = ?');
  needsReferralCode.forEach((t) => {
    const base = (t.name || 'teacher').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 10) || 'teacher';
    setCode.run(`${base}${t.id}${Math.floor(100 + Math.random() * 900)}`, t.id);
  });
}

// Flips any test whose scheduled time has arrived from draft to published.
// Called at the top of routes that list tests, so scheduling needs no
// separate background job/cron process.
function autoPublishDueTests() {
  db.prepare(
    "UPDATE tests SET status = 'published', scheduled_at = NULL WHERE status = 'draft' AND scheduled_at IS NOT NULL AND datetime(scheduled_at) <= datetime('now')"
  ).run();
}
db.autoPublishDueTests = autoPublishDueTests;

// Backfill a parent login PIN for any student added before this feature existed.
const needsParentPin = db.prepare("SELECT id FROM students WHERE parent_pin = ''").all();
if (needsParentPin.length) {
  const setPin = db.prepare('UPDATE students SET parent_pin = ? WHERE id = ?');
  needsParentPin.forEach((s) => setPin.run(String(Math.floor(1000 + Math.random() * 9000)), s.id));
}

// Blog posts written in the admin dashboard (/admin/blog) and shown at /blog.
db.exec(`
CREATE TABLE IF NOT EXISTS blog_posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  meta_description TEXT NOT NULL DEFAULT '',
  cover_image_url TEXT NOT NULL DEFAULT '',
  body_html TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft', -- draft | published
  published_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_blog_posts_status ON blog_posts(status, published_at);
`);

// YouTube lessons a teacher shares with one class; students watch them from
// their dashboard.
db.exec(`
CREATE TABLE IF NOT EXISTS video_lessons (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  teacher_id INTEGER NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  batch_id INTEGER NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  chapter TEXT NOT NULL DEFAULT '',
  youtube_id TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_video_lessons_batch ON video_lessons(batch_id, created_at);
`);

// Institute pack: one institute (coaching centre) holds the plan; its admin
// (the owner teacher) creates teacher logins. Plan values are mirrored onto
// every member teacher's row by lib/institutes.js syncMembers().
db.exec(`
CREATE TABLE IF NOT EXISTS institutes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  owner_teacher_id INTEGER REFERENCES teachers(id) ON DELETE SET NULL,
  plan TEXT NOT NULL DEFAULT 'inst_trial',
  plan_expires_at TEXT,
  max_teachers INTEGER NOT NULL DEFAULT 2,
  max_students INTEGER NOT NULL DEFAULT 20,
  ai_limit_monthly INTEGER NOT NULL DEFAULT 40,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`);
ensureColumn('teachers', 'institute_id', 'INTEGER REFERENCES institutes(id) ON DELETE SET NULL');
ensureColumn('teachers', 'institute_role', 'TEXT'); // 'owner' | 'teacher' | NULL (individual teacher)
ensureColumn('teachers', 'must_change_password', 'INTEGER NOT NULL DEFAULT 0');
// Institute Refer & earn: each referred buyer gives the institute one 40%-off
// coupon for its next plan purchase (lib/referrals.js, routes/payments.js).
ensureColumn('institutes', 'referral_coupons', 'INTEGER NOT NULL DEFAULT 0');
ensureColumn('payments', 'discount_pct', 'INTEGER NOT NULL DEFAULT 0');

// AI credits (lib/credits.js, lib/usage.js). ai_usage.count now holds monthly
// CREDITS used (not generations). ai_calls logs every AI call with its credit
// charge and real API cost; credit_topups holds purchased packs (belonging
// to a teacher, or to an institute when institute_id is set).
db.exec(`
CREATE TABLE IF NOT EXISTS ai_calls (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  teacher_id INTEGER NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  institute_id INTEGER,
  feature TEXT NOT NULL,
  credits INTEGER NOT NULL,
  topup_credits INTEGER NOT NULL DEFAULT 0,
  provider TEXT,
  model TEXT,
  input_tokens INTEGER,
  output_tokens INTEGER,
  cost_inr REAL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_ai_calls_teacher_time ON ai_calls(teacher_id, created_at);
CREATE TABLE IF NOT EXISTS credit_topups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  teacher_id INTEGER REFERENCES teachers(id) ON DELETE CASCADE,
  institute_id INTEGER REFERENCES institutes(id) ON DELETE CASCADE,
  credits INTEGER NOT NULL,
  remaining INTEGER NOT NULL,
  expires_at TEXT NOT NULL,
  payment_id INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS app_meta (
  key TEXT PRIMARY KEY,
  value TEXT
);
`);

// Career aptitude test (lib/career/, routes/career.js).
// career_seats: bought per report tier; one seat = one student report.
// career_batches: one assessment a teacher runs (e.g. "Class 10 A, 2026"),
//   shared with students through its code.
// career_attempts: one student's test. status: 'in_progress' | 'done' |
//   'locked' (submitted, but no seat was free — unlocked when seats are added).
//   ai_status: 'none' | 'pending' | 'ready' | 'failed'.
db.exec(`
CREATE TABLE IF NOT EXISTS career_seats (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  teacher_id INTEGER REFERENCES teachers(id) ON DELETE CASCADE,
  institute_id INTEGER REFERENCES institutes(id) ON DELETE CASCADE,
  tier TEXT NOT NULL,
  qty INTEGER NOT NULL,
  remaining INTEGER NOT NULL,
  payment_id INTEGER,
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS career_batches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  teacher_id INTEGER NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  school TEXT NOT NULL DEFAULT '',
  level TEXT NOT NULL DEFAULT '10',
  tier TEXT NOT NULL DEFAULT 'standard',
  language TEXT NOT NULL DEFAULT 'English',
  code TEXT NOT NULL UNIQUE,
  open INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS career_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  batch_id INTEGER NOT NULL REFERENCES career_batches(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE,
  student_name TEXT NOT NULL,
  section TEXT NOT NULL DEFAULT '',
  roll_no TEXT NOT NULL DEFAULT '',
  current_stream TEXT NOT NULL DEFAULT '',
  aspiration TEXT NOT NULL DEFAULT '',
  parent_phone TEXT NOT NULL DEFAULT '',
  language TEXT NOT NULL DEFAULT 'English',
  status TEXT NOT NULL DEFAULT 'in_progress',
  answers_json TEXT NOT NULL DEFAULT '{}',
  result_json TEXT,
  top_key TEXT,
  needs_counselling INTEGER NOT NULL DEFAULT 0,
  ai_status TEXT NOT NULL DEFAULT 'none',
  ai_json TEXT,
  started_at TEXT NOT NULL DEFAULT (datetime('now')),
  submitted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_career_attempts_batch ON career_attempts(batch_id, status);
CREATE INDEX IF NOT EXISTS idx_career_batches_teacher ON career_batches(teacher_id);
`);

// Question papers (lib/papers.js, routes/papers.js). header_json: school,
// exam, class, subject, duration, instructions. sections_json: [{ key, type
// ('mcq'|'short'|'long'), title, marks, questions: [...] }] — a snapshot, so
// later edits to tests never change a printed paper. seed drives the
// shuffled B/C/D sets.
db.exec(`
CREATE TABLE IF NOT EXISTS papers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  teacher_id INTEGER NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  header_json TEXT NOT NULL DEFAULT '{}',
  sections_json TEXT NOT NULL DEFAULT '[]',
  sets INTEGER NOT NULL DEFAULT 1,
  seed INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_papers_teacher ON papers(teacher_id, created_at);
`);

// OMR scanning (lib/omr/, routes/omr.js). One row per scanned answer sheet.
// answers_json: chosen option per MCQ in that SET's printed order (0-3, null
// = blank, "M" = more than one filled). omr_tests_json on papers maps
// batch id -> the ClassCoach test that OMR results were saved into.
db.exec(`
CREATE TABLE IF NOT EXISTS omr_scans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  paper_id INTEGER NOT NULL REFERENCES papers(id) ON DELETE CASCADE,
  set_letter TEXT NOT NULL DEFAULT 'A',
  roll TEXT NOT NULL DEFAULT '',
  student_id INTEGER REFERENCES students(id) ON DELETE SET NULL,
  answers_json TEXT NOT NULL DEFAULT '[]',
  correct INTEGER NOT NULL DEFAULT 0,
  wrong INTEGER NOT NULL DEFAULT 0,
  blank INTEGER NOT NULL DEFAULT 0,
  multiple INTEGER NOT NULL DEFAULT 0,
  score REAL NOT NULL DEFAULT 0,
  filename TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_omr_scans_paper ON omr_scans(paper_id, created_at);
`);
// Real teacher testimonials for the homepage, added by the admin
// (routes/admin.js). Only rows with visible = 1 are shown.
db.exec(`
CREATE TABLE IF NOT EXISTS testimonials (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT '',
  quote TEXT NOT NULL,
  visible INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`);
// Free no-login tools (routes/freeTools.js). free_tool_uses rate-limits the
// AI tools per visitor and per day; free_papers keeps a generated paper so
// its print / answer-key links work for 30 days.
db.exec(`
CREATE TABLE IF NOT EXISTS free_tool_uses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tool TEXT NOT NULL,
  ip_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_free_tool_uses ON free_tool_uses(tool, created_at);
CREATE TABLE IF NOT EXISTS free_papers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  token TEXT NOT NULL UNIQUE,
  header_json TEXT NOT NULL,
  sections_json TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`);
// Where a teacher first came from (cookie set on public pages, saved at signup).
ensureColumn('teachers', 'signup_source', "TEXT NOT NULL DEFAULT ''");
// Email broadcast campaign (broadcast.js --campaign=…): 'tutors' or 'schools'.
ensureColumn('email_leads', 'campaign', "TEXT NOT NULL DEFAULT 'tutors'");
// Free pilot: 10 Standard career seats, given once (routes/career.js).
ensureColumn('teachers', 'career_pilot_given', 'INTEGER NOT NULL DEFAULT 0');
// College course-fit (lib/career/colleges.js): an assessment can rank one
// college's own programmes, alert its admissions team, and track each
// student as an admission lead.
ensureColumn('career_batches', 'catalog', "TEXT NOT NULL DEFAULT ''");
ensureColumn('career_batches', 'notify_email', "TEXT NOT NULL DEFAULT ''");
ensureColumn('career_attempts', 'student_phone', "TEXT NOT NULL DEFAULT ''");
ensureColumn('career_attempts', 'student_email', "TEXT NOT NULL DEFAULT ''");
ensureColumn('career_attempts', 'lead_status', "TEXT NOT NULL DEFAULT 'new'");
ensureColumn('career_attempts', 'lead_note', "TEXT NOT NULL DEFAULT ''");
ensureColumn('papers', 'omr_negative', 'REAL NOT NULL DEFAULT 0');
ensureColumn('papers', 'omr_tests_json', "TEXT NOT NULL DEFAULT '{}'");

// CampusOne — campus career readiness (lib/campus/, routes/campus.js).
// campus_cohorts: one group a placement officer runs (e.g. "B.Com final
//   year 2026–27"), tied to one domain (fintech, analytics, …) and shared
//   with students through its code.
// campus_jobs: target roles students can aim for — added by staff from a
//   real job description (skills extracted from it) or from a domain role
//   template. skills_json: array of skill keys from lib/campus/domains.js.
// campus_students: one student's career profile. skills_json: { skillKey:
//   level 0-4 }. resume_json: the resume builder's fields. Students reach
//   their page by a secret token link (no password), like the career test.
//   placed_*: the offer they accepted (placed_ctc in lakh per year).
// campus_companies: the group's company finder list (top hiring companies
//   for the domain), built by staff or added when a recruiter posts a job.
// "Hire from us": a company posts an opening at /hire/:hire_code; it lands
//   as a campus_jobs row with status 'pending' until staff approve it, and
//   the recruiter gets a private link (recruiter_token) to the students
//   staff shortlist for it (campus_shortlist).
// campus_coach_msgs: the student's AI job coach chat.
db.exec(`
CREATE TABLE IF NOT EXISTS campus_cohorts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  teacher_id INTEGER NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  college TEXT NOT NULL DEFAULT '',
  domain TEXT NOT NULL DEFAULT 'fintech',
  ready_threshold INTEGER NOT NULL DEFAULT 80,
  code TEXT NOT NULL UNIQUE,
  hire_code TEXT UNIQUE,
  open INTEGER NOT NULL DEFAULT 1,
  coach_ai INTEGER NOT NULL DEFAULT 0,
  fee_model TEXT NOT NULL DEFAULT 'licence',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS campus_jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cohort_id INTEGER NOT NULL REFERENCES campus_cohorts(id) ON DELETE CASCADE,
  company TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL,
  location TEXT NOT NULL DEFAULT '',
  salary TEXT NOT NULL DEFAULT '',
  jd_text TEXT NOT NULL DEFAULT '',
  skills_json TEXT NOT NULL DEFAULT '[]',
  source TEXT NOT NULL DEFAULT 'jd',
  status TEXT NOT NULL DEFAULT 'live',
  openings INTEGER,
  recruiter_name TEXT NOT NULL DEFAULT '',
  recruiter_email TEXT NOT NULL DEFAULT '',
  recruiter_phone TEXT NOT NULL DEFAULT '',
  recruiter_token TEXT UNIQUE,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS campus_students (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cohort_id INTEGER NOT NULL REFERENCES campus_cohorts(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  roll_no TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  degree TEXT NOT NULL DEFAULT '',
  skills_json TEXT NOT NULL DEFAULT '{}',
  target_job_id INTEGER REFERENCES campus_jobs(id) ON DELETE SET NULL,
  resume_json TEXT NOT NULL DEFAULT '{}',
  last_nudged_at TEXT,
  placed_company TEXT NOT NULL DEFAULT '',
  placed_role TEXT NOT NULL DEFAULT '',
  placed_ctc REAL,
  placed_at TEXT,
  coach_day TEXT,
  coach_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS campus_companies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cohort_id INTEGER NOT NULL REFERENCES campus_cohorts(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  sector TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  website TEXT NOT NULL DEFAULT '',
  roles TEXT NOT NULL DEFAULT '',
  hiring_months TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'researching',
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (cohort_id, name)
);
CREATE TABLE IF NOT EXISTS campus_shortlist (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  job_id INTEGER NOT NULL REFERENCES campus_jobs(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES campus_students(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'shortlisted',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (job_id, student_id)
);
CREATE TABLE IF NOT EXISTS campus_coach_msgs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER NOT NULL REFERENCES campus_students(id) ON DELETE CASCADE,
  role TEXT NOT NULL,
  text TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_campus_cohorts_teacher ON campus_cohorts(teacher_id);
CREATE INDEX IF NOT EXISTS idx_campus_companies_cohort ON campus_companies(cohort_id);
CREATE INDEX IF NOT EXISTS idx_campus_shortlist_job ON campus_shortlist(job_id);
CREATE INDEX IF NOT EXISTS idx_campus_coach_student ON campus_coach_msgs(student_id);
CREATE INDEX IF NOT EXISTS idx_campus_jobs_cohort ON campus_jobs(cohort_id);
CREATE INDEX IF NOT EXISTS idx_campus_students_cohort ON campus_students(cohort_id);
`);
// Skill checks (lib/campus/skill_tests.js): one row per test a student starts.
// picked_json: the bank indexes of its questions (answers stay server-side).
// campus_students.verified_json: { skillKey: { level, correct, total, at } } —
// a verified level replaces the student's self-rating in every match.
db.exec(`
CREATE TABLE IF NOT EXISTS campus_skill_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER NOT NULL REFERENCES campus_students(id) ON DELETE CASCADE,
  skill TEXT NOT NULL,
  picked_json TEXT NOT NULL,
  correct INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  completed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_campus_attempts_student ON campus_skill_attempts(student_id, skill);
`);
ensureColumn('campus_students', 'verified_json', "TEXT NOT NULL DEFAULT '{}'");

// node:sqlite's DatabaseSync has no built-in transaction() helper like
// better-sqlite3 did — this adds one back with the same calling convention
// (db.transaction(fn) returns a function that runs fn inside BEGIN/COMMIT,
// rolling back on any thrown error) so the rest of the app didn't need to change.
// Raise network (lib/network.js): VasulBook fee collection + selling tests on TestMandi.
ensureColumn('teachers', 'vasulbook_linked', 'INTEGER NOT NULL DEFAULT 0');
ensureColumn('teachers', 'testmandi_seller', 'INTEGER NOT NULL DEFAULT 0');
db.exec(`CREATE TABLE IF NOT EXISTS testmandi_listings (
  test_id INTEGER PRIMARY KEY REFERENCES tests(id) ON DELETE CASCADE,
  teacher_id INTEGER NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  tm_test_id TEXT NOT NULL,
  url TEXT NOT NULL,
  price INTEGER NOT NULL,
  category TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
)`);
db.exec(`CREATE TABLE IF NOT EXISTS fee_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  teacher_id INTEGER NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  batch_id INTEGER NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  amount INTEGER NOT NULL,
  students INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(batch_id, label)
)`);

db.transaction = function wrapTransaction(fn) {
  return function runInTransaction(...args) {
    db.exec('BEGIN');
    try {
      const result = fn(...args);
      db.exec('COMMIT');
      return result;
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  };
};

module.exports = db;
