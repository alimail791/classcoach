// Public, indexable landing pages — each aimed at one thing tutors search for,
// so ClassCoach can rank for more than its own name. Every claim here is a
// real feature (see views/home.ejs, lib/plans.js and data/neet_bank.json);
// keep it that way when editing. Rendered by views/landing.ejs, listed in
// /sitemap.xml and linked from the homepage footer.
//
// Slugs must not start with any robots.txt Disallow prefix in server.js
// (/student, /parent, /tests, /reports, ...) — robots rules are prefix
// matches, so e.g. "/student-progress-report" was blocked from Google.

const LANDING_PAGES = {
  'neet-test-generator': {
    nav: 'NEET test generator',
    title: 'NEET Test Generator for Coaching Classes & Tutors — ClassCoach',
    description:
      'Build NEET chapter tests in minutes from a ready bank of 3,600+ NEET Physics, Chemistry and Biology questions, including 2,100+ previous-year questions. Auto-graded, with chapter-wise weak-area reports for every student.',
    eyebrow: 'For NEET coaches',
    h1: 'NEET test generator for coaching classes',
    intro:
      'Pick the chapters, choose a difficulty, and ClassCoach builds a NEET test for your batch from a ready question bank — no typing questions, no marking. Every answer is graded the moment a student submits, and you see exactly which chapter each student is weak in.',
    stats: [
      { value: '3,600+', label: 'NEET questions ready to use' },
      { value: '98', label: 'chapters across Physics, Chemistry & Biology' },
      { value: '2,100+', label: 'previous-year NEET questions' }
    ],
    sections: [
      {
        h2: 'A ready NEET question bank, tagged chapter by chapter',
        p: 'The bank covers NEET Physics, Chemistry and Biology, with every question tagged by chapter and difficulty (easy, medium, hard). Tick the chapters you have finished in class, filter to previous-year questions only if you want PYQ practice, and the test is ready for your batch to take on their own phones.'
      },
      {
        h2: 'Auto-grading and weak-chapter reports',
        p: 'Objective answers grade instantly — there is no marking pile after a test. Results roll up into a per-student, per-chapter picture, so you can see that a student is strong in Kinematics but losing marks in Gravitation, and plan your next class around it.'
      },
      {
        h2: 'Your own questions too',
        p: 'Paste a syllabus or upload a PDF and ClassCoach drafts chapter-tagged questions with AI for you to review — useful for your own notes, school-board revision, or JEE topics. Any test can also be downloaded as a printable PDF question paper with a separate answer key.'
      }
    ],
    steps: [
      { h: 'Choose chapters', p: 'Tick the NEET chapters to cover and set the difficulty, or limit it to previous-year questions.' },
      { h: 'Publish to your batch', p: 'Students take the test on their own phone, with their own login.' },
      { h: 'See the weak chapters', p: 'Scores grade instantly. You and parents see the chapter-wise picture.' }
    ],
    pricingNote:
      'NEET & JEE coaching plans start at ₹599 a month for up to 20 students, or ₹5,999 a year — about ₹25 per student a month. Every plan starts with a free 7-day trial.',
    faqs: [
      {
        q: 'Which subjects does the NEET question bank cover?',
        a: 'Physics, Chemistry and Biology for NEET — 98 chapters in total, each question tagged by chapter and difficulty, with over 2,100 previous-year NEET questions.'
      },
      {
        q: 'Can I add my own questions as well?',
        a: 'Yes. Generate questions with AI from a syllabus or PDF, review and edit them, and use them alongside the ready bank.'
      },
      {
        q: 'Can students take the test offline?',
        a: 'Download any test as a printable PDF question paper and run it on paper; you keep the answer key for yourself.'
      },
      {
        q: 'How much does it cost?',
        a: 'NEET & JEE plans are ₹599/month for up to 20 students, ₹1,199/month for up to 50 and ₹1,999/month for up to 100, with cheaper yearly options. The first 7 days are a free trial — no card needed.'
      }
    ],
    signup: '/signup?track=neet_jee'
  },

  'online-test-maker': {
    nav: 'Online test maker',
    // Search Console (15 Nov–12 Dec 2026): "how to create online test for students",
    // "free online test maker for teachers", "create online assessment" and "how to
    // conduct online tests" showed ClassCoach at positions 10–50. Title and FAQs now
    // use the searchers' own words.
    title: 'Online Test Maker for Teachers: Create & Conduct Online Tests (Auto-Graded) | ClassCoach',
    description:
      'Create an online test for students in minutes: AI drafts the questions from your chapter, students take it on their phones from a WhatsApp link, and MCQs are marked instantly. Free for 7 days, no card.',
    eyebrow: 'For tutors & small coaching classes',
    h1: 'Online test maker with automatic grading',
    intro:
      'Turn your syllabus into a ready-to-use test, send it to your class, and let ClassCoach grade the objective answers the moment each student submits. Built for individual teachers and small coaching classes — not a big-school system you need training to use.',
    stats: [
      { value: 'Minutes', label: 'from syllabus to a ready test' },
      { value: 'Instant', label: 'grading for MCQ & fill-in-the-blank' },
      { value: '₹0', label: 'for your first 7 days' }
    ],
    sections: [
      {
        h2: 'AI question generation from your syllabus',
        p: 'Paste a chapter outline or upload a PDF, and ClassCoach drafts chapter-tagged questions in minutes. You review and edit anything that needs a fix before publishing — the test is always yours.'
      },
      {
        h2: 'Students test on their own phones',
        p: 'Each student gets their own login. Add your whole class at once by importing a .csv or .xlsx list, or add students one at a time. When there is no reliable internet, download the test as a printable PDF question paper instead.'
      },
      {
        h2: 'Grading that does itself',
        p: 'MCQ and fill-in-the-blank answers are marked automatically on submit. Descriptive answers go to a simple marking screen where you award marks, and the final score updates as soon as you are done.'
      }
    ],
    steps: [
      { h: 'Upload your syllabus', p: 'Paste a chapter outline or upload a PDF — ClassCoach drafts questions by chapter.' },
      { h: 'Review and publish', p: 'Edit anything that needs a fix, then publish the test for your class.' },
      { h: 'Get results and reports', p: 'Objective answers grade instantly; you see weak chapters and parents get an update.' }
    ],
    pricingNote:
      'Plans are per teacher, every 2 months: Starter ₹499 for up to 20 students, Growth ₹999 for up to 50, and Pro ₹1,999 for up to 100. Yearly plans save more: ₹2,499, ₹4,999 and ₹9,999. Every plan includes monthly AI credits (100, 250 or 600; more on yearly). Start with a free 7-day trial for up to 10 students.',
    faqs: [
      {
        q: 'How do I create an online test for students?',
        a: 'Pick the chapter, let the AI draft the questions (or type your own), set the marks and time, and publish. Students get a link they open on any phone, with no app to install. MCQ and fill-in-the-blank answers are marked the moment each student submits.'
      },
      {
        q: 'How do I conduct an online test for my class?',
        a: 'Import your class list from a spreadsheet once, then send the test link to the class WhatsApp group. Each student logs in and answers on their own phone within the time you set, and you watch submissions and scores come in on your dashboard.'
      },
      {
        q: 'Is there a free online test maker for teachers?',
        a: 'ClassCoach is free for your first 7 days with up to 10 students, no card needed. If you only need a printed paper, the free question paper generator makes one with an answer key with no login at all.'
      },
      {
        q: 'Does it work for descriptive or long-answer questions?',
        a: 'Yes. Objective answers are graded automatically; descriptive answers are graded by you on a simple marking screen, and the score updates once you are done.'
      },
      {
        q: 'Can I print the test?',
        a: 'Any test downloads as a PDF question paper, with a separate answer key for you.'
      },
      {
        q: 'Can I add my whole class at once?',
        a: 'Yes — import a class list from a .csv or .xlsx spreadsheet. Each student and each parent gets their own separate login.'
      },
      {
        q: 'Where is my data stored?',
        a: 'On ClassCoach\u2019s own secure servers. It is used only to run ClassCoach for you, and you can download a full backup at any time.'
      }
    ],
    signup: '/signup'
  },

  'progress-reports-for-parents': {
    nav: 'Parent progress reports',
    // Search Console (Dec 2026): "how to generate quiz reports for parents", "math
    // program that sends parents a progress report after each class" and a test-prep
    // question about reports "without spreadsheets" showed this site at positions 4–5
    // with no clicks. Title, description and FAQs now answer those questions.
    title: 'Send Parents a Progress Report After Every Test (No Spreadsheets) | ClassCoach',
    description:
      'Every test your students take becomes a chapter-wise progress report for parents automatically: score, strong and weak chapters. Share it on WhatsApp, by email or a parent login. For tutors, coaching and test-prep classes.',
    eyebrow: 'For tutors who report to parents',
    h1: 'Chapter-wise progress reports parents actually understand',
    intro:
      'Parents want to know more than a mark out of 50. ClassCoach turns every graded test into a chapter-wise picture of what each student has mastered and where they are slipping — and shares it with parents the moment it is ready.',
    stats: [
      { value: '3 ways', label: 'to share: link, email or parent login' },
      { value: 'Per chapter', label: 'strengths and weak areas, not just a score' },
      { value: 'Instant', label: 'reports as soon as a test is graded' }
    ],
    sections: [
      {
        h2: 'More than a score',
        p: 'Every result rolls up into a per-student, per-chapter view. A parent can see that their child scores well in Kinematics but needs work on Gravitation — and you have the same picture to plan revision.'
      },
      {
        h2: 'Share it however suits the family',
        p: 'Send a shareable link over WhatsApp or any app you like, email it directly, or give parents their own separate login where every report you share appears automatically.'
      },
      {
        h2: 'No extra work for you',
        p: 'Reports come straight from the tests your students already take in ClassCoach. Objective answers grade themselves, so the report is ready the moment a student submits.'
      }
    ],
    steps: [
      { h: 'Run a test', p: 'Create a test from your syllabus or question bank and publish it to your class.' },
      { h: 'Results grade themselves', p: 'Objective answers are marked on submit and roll up by chapter.' },
      { h: 'Parents get the update', p: 'Share by link, email or their own parent login.' }
    ],
    pricingNote:
      'Parent reports are included in every plan. Plans start at ₹499 for 2 months, or ₹2,499 a year, for up to 20 students, after a free 7-day trial.',
    faqs: [
      {
        q: 'How do I generate quiz or test reports for parents?',
        a: 'You don’t build them. When a student finishes a test or quiz in ClassCoach, objective answers are marked and the report is made for you: the score plus how the student did in each chapter. Share it with the parent from the result screen.'
      },
      {
        q: 'Can I send parents a progress report after every class or test, without spreadsheets?',
        a: 'Yes. That is what ClassCoach is for. Run a short test after each class or week; every result rolls into the student’s chapter-wise report automatically, so there is nothing to copy into a spreadsheet. It works for maths tutors, coaching centres and test-prep companies alike.'
      },
      {
        q: 'How do parents receive the report?',
        a: 'Three ways: a shareable link you send however you like, a direct email, or their own separate parent login where every shared report appears automatically.'
      },
      {
        q: 'Do parents need to install an app?',
        a: 'No. Reports open in any phone browser from the link, email or parent login.'
      },
      {
        q: 'What does the report show?',
        a: 'The student’s score plus a chapter-wise breakdown of strengths and weak areas, built from the tests they take in ClassCoach.'
      }
    ],
    signup: '/signup'
  },
  // ---- School & exam tools (Nov 2026). Optional fields used below:
  // demo: true shows a "Book a free demo" WhatsApp button (SALES_WHATSAPP /
  // CAREER_COUNSEL_WHATSAPP); sample: { label, href } a second button;
  // primary / ctaH2 / ctaP override the default trial wording.
  'aptitude-test-for-class-10-and-12': {
    nav: 'Career aptitude test',
    title: 'Career Aptitude Test for Class 10 & 12 Online — See a Free Sample Report | ClassCoach',
    description:
      'Online career aptitude and psychometric test for schools. After Class 10 it recommends a stream (PCB, PCM, Commerce, Humanities); after Class 12 it recommends courses, careers and entrance exams. Personal reports in English or 9 Indian languages, plus a class summary for the principal.',
    eyebrow: 'For schools, coaching centres & counsellors',
    h1: 'Career aptitude test for Class 10 and Class 12 students',
    intro:
      'A 40-minute online test that looks at aptitude, interests and work style, then gives every student a clear report: which stream to take after Class 10, or which courses, careers and entrance exams fit after Class 12. Parents get a note they can understand, and the principal gets a one-page class summary.',
    stats: [
      { value: '96', label: 'questions: aptitude, interests and work style' },
      { value: '9', label: 'report languages — English, Hindi, Tamil, Telugu and more' },
      { value: '₹199', label: 'per student for schools testing 300+ students' }
    ],
    sections: [
      {
        h2: 'After Class 10: which stream fits?',
        p: 'The report ranks Science with Biology (PCB), Science with Maths (PCM), Commerce, Humanities and Diploma / vocational paths for each student, explains why, and lists the courses and entrance exams each stream leads to — NEET, JEE, CA Foundation, CLAT, NIFT and more.'
      },
      {
        h2: 'After Class 12: which course and career?',
        p: 'Students choose their current stream, and the report recommends from 14 career fields — medicine, engineering, computer science, law, design, commerce, management, civil services and others — only where their subjects allow. Strong fits that would need different subjects are shown honestly, not hidden.'
      },
      {
        h2: 'Built for a whole school, not one student at a time',
        p: 'Share one link, code or QR code and students take the test on phones or in the computer lab — no logins to create. You see results as they come in, flag students who need counselling (close calls, stress, goals that don’t match the results), and print a principal summary with the stream split for the class.'
      },
      {
        h2: 'Reports parents actually read',
        p: 'Standard and Premium reports add a personal write-up in English, Hindi, Tamil, Telugu, Kannada, Malayalam, Marathi, Bengali or Gujarati, with strengths, areas to build, next steps and a note for parents. Send each report to the parent on WhatsApp in one tap.'
      }
    ],
    steps: [
      { h: 'Create the assessment', p: 'Choose the Class 10 or Class 12 version, the report type and the default language.' },
      { h: 'Students take it', p: 'They open the link or scan the QR code — about 40 minutes, on any phone or lab computer.' },
      { h: 'Share the reports', p: 'Each student gets a printable report; you get the class summary and a counselling list.' }
    ],
    pricingNote:
      'Per student: Basic ₹299, Standard ₹599 (₹249 for 100+ students, ₹199 for 300+), Premium ₹999 including a 1:1 counselling session. Every new account gets 10 free Standard reports to pilot with one section.',
    pricingHref: '/signup?next=/career',
    faqs: [
      { q: 'Is this a psychometric test?', a: 'Yes — it combines an aptitude test (verbal, numerical, logical and spatial reasoning) with an interest inventory based on the RIASEC model and a short work-style questionnaire. It is guidance to start a conversation with students and parents, not a final verdict.' },
      { q: 'Do students need to install anything or create logins?', a: 'No. They open a link, enter a code at www.classcoach.in/c, or scan a QR code, type their name and start. Progress is saved on the device if the page is closed by mistake.' },
      { q: 'Can we try it before buying for the whole school?', a: 'Yes. Every new account gets 10 free Standard reports, enough to pilot with one section. Book a free demo on WhatsApp and we will set it up with you.' },
      { q: 'Which languages are the reports in?', a: 'Basic reports are in English. Standard and Premium reports can be written in English, Hindi, Tamil, Telugu, Kannada, Malayalam, Marathi, Bengali or Gujarati — students choose when they start.' },
      { q: 'How do schools pay?', a: 'Online by UPI, card or netbanking, or by bank transfer for larger orders — message us and we add the seats to your account.' }
    ],
    signup: '/signup?next=/career',
    demo: true,
    sample: { label: 'See a sample report', href: '/sample-career-report' },
    primary: 'Get 10 free reports',
    ctaH2: 'Pilot it with one section — free.',
    ctaP: 'Sign up, create an assessment and share the link. Your first 10 Standard reports are on us.'
  },

  'question-paper-generator': {
    nav: 'Question paper generator',
    title: 'AI Question Paper Generator with Answer Key & 4 Sets (A/B/C/D) — ClassCoach',
    description:
      'Make print-ready question papers in minutes: your school header, MCQ, short and long answer sections with marks, a difficulty mix, answer key with marking points, and up to 4 shuffled sets to stop copying.',
    eyebrow: 'For schools, tutors & coaching centres',
    h1: 'AI question paper generator for teachers',
    answer: {
      q: 'How does an AI question paper generator work?',
      a: 'You set the pattern — sections, number of questions, marks and difficulty — and pick the chapters. ClassCoach fills the paper from your own question bank first (free), and AI writes only the questions that are missing, following your class, subject and difficulty mix. You review every question, then print the paper with an answer key and up to 4 shuffled sets.'
    },
    shots: [
      { src: 'papers', title: 'Set the pattern', caption: 'School header, exam name, time, instructions, and the sections with questions and marks.', alt: 'ClassCoach question paper generator form with paper header and sections' },
      { src: 'test-edit', title: 'Review every question', caption: 'Chapter-tagged questions you can edit or remove before printing.', alt: 'ClassCoach question list tagged by chapter' }
    ],
    related: [
      { href: '/omr-sheet-scanner', label: 'OMR sheet scanner' },
      { href: '/best-ai-tools-for-teachers', label: 'Best AI tools for teachers' },
      { href: '/ai-lesson-plan-generator', label: 'AI lesson plan generator' },
      { href: '/ai-answer-sheet-evaluation', label: 'AI answer sheet evaluation' },
      { href: '/free-question-paper-generator', label: 'Free question paper generator (no login)' }
    ],
    intro:
      'Set the sections and marks, pick the chapters, and ClassCoach builds a print-ready paper with your school or institute header and a matching answer key. Print up to 4 shuffled sets — A, B, C and D — so students sitting together get different papers.',
    stats: [
      { value: '4', label: 'shuffled sets per paper, each with its own key' },
      { value: '3', label: 'section types: MCQ, short answer, long answer' },
      { value: '₹0', label: 'for papers built from your question bank' }
    ],
    sections: [
      { h2: 'Your questions first, AI only for the gaps', p: 'Papers are filled from the questions in your own ClassCoach tests (and the 3,600+ question NEET bank on NEET/JEE plans). If the chapters you pick don’t have enough, AI writes only the missing questions — MCQs, short and long answers — following your class, subject and difficulty mix.' },
      { h2: 'A real exam paper, ready to print', p: 'School name, exam name, class, subject, time and maximum marks at the top, general instructions, numbered sections with marks shown for every question. It prints cleanly on A4, including chemistry and physics symbols, and works for papers in Indian languages.' },
      { h2: 'Answer key and marking scheme', p: 'Every set gets its own answer key: the correct option for each MCQ and the key points a full-marks answer needs for short and long questions — ready for whoever is correcting.' },
      { h2: 'Scan the MCQs with your phone', p: 'Print an OMR sheet for each set and check the MCQ section by photographing the sheets — no manual counting. Or turn the paper into an online test for your batch in one click.' }
    ],
    steps: [
      { h: 'Set the pattern', p: 'Header, sections, marks per question, difficulty mix and the number of sets.' },
      { h: 'Pick chapters', p: 'Tick chapters from your question bank, or type topics for AI.' },
      { h: 'Review and print', p: 'Remove any question you don’t want, then print each set and its answer key.' }
    ],
    pricingNote:
      'Included in every ClassCoach plan — school & general plans start at ₹499 for 2 months. Papers built from your question bank are free; AI-written questions use 2 credits plus 1 per 10 questions.',
    faqs: [
      { q: 'Can I make different sets of the same paper?', a: 'Yes, up to 4 (A, B, C, D). Sets B to D shuffle the order of MCQs and their options, and each set has its own answer key and OMR sheet.' },
      { q: 'Where do the questions come from?', a: 'From the tests you have created in ClassCoach (and the NEET bank on NEET/JEE plans). AI fills in only what is missing, and every AI question is marked so you can check it.' },
      { q: 'Can I download it as a PDF?', a: 'Yes — open the paper and choose Print, then Save as PDF. The layout is set up for A4.' },
      { q: 'Does it work for state board and CBSE patterns?', a: 'You set the sections, number of questions and marks, so you can match CBSE, state board or your own pattern.' }
    ],
    signup: '/signup?next=/papers',
    demo: true
  },

  'omr-sheet-scanner': {
    nav: 'OMR sheet scanner',
    title: 'OMR Sheet Scanner App: Check OMR Sheets with Your Phone, No Machine | ClassCoach',
    description:
      'Print OMR answer sheets for your test, then check them by photographing them with your phone. Reads answers, roll numbers and the paper set, flags blank and double-marked answers, supports negative marking and exports results.',
    eyebrow: 'For coaching centres & schools',
    h1: 'OMR sheet scanner — check answer sheets with your phone',
    intro:
      'No OMR machine needed. Print ClassCoach OMR sheets for your test, let students fill them with a pen, then photograph the sheets on your phone and upload them together. Every sheet is read and marked against the right answer key in about a second.',
    stats: [
      { value: '125', label: 'questions per OMR sheet, options A–D' },
      { value: '~1 sec', label: 'to read and mark each sheet' },
      { value: '₹0.10', label: 'about, per sheet (1 credit for 10 sheets)' }
    ],
    sections: [
      { h2: 'Just take a photo', p: 'Four black corner squares let ClassCoach straighten a tilted or rotated photo, and a QR code on each sheet tells it which paper and which set (A–D) it is. Shadows, a slight angle or a sheet photographed upside down are handled.' },
      { h2: 'Roll numbers matched to students', p: 'Students fill a 6-digit roll number. Pick the batch and each sheet is matched to the right student, with unclear or repeated roll numbers flagged for you to fix.' },
      { h2: 'Mistakes are flagged, not guessed', p: 'Blank answers and questions with two circles filled are detected and shown, so you can check them. You can correct any sheet by hand before saving.' },
      { h2: 'NEET-style negative marking and reports', p: 'Set the marks taken off for a wrong answer and every sheet is re-marked. Download a CSV, or save the marks to your class so they appear in student reports and parent reports.' }
    ],
    steps: [
      { h: 'Print the sheets', p: 'One OMR sheet per set of your question paper, on plain A4 — photocopies work.' },
      { h: 'Photograph them', p: 'Snap each filled sheet flat with all four corners in view, and upload them together.' },
      { h: 'Get the marks', p: 'Scores, right / wrong / blank counts and a CSV, ready in a minute.' }
    ],
    pricingNote:
      'Included in every ClassCoach plan, including the institute pack for coaching centres. Scanning uses 1 AI credit per 10 sheets; top-ups start at 100 credits for ₹99.',
    faqs: [
      { q: 'Do I need a special scanner or OMR paper?', a: 'No. Print the sheets on any printer on plain A4 paper and use your phone camera. Print at 100% (actual size).' },
      { q: 'How many questions does one sheet hold?', a: 'Up to 125 multiple choice questions with options A to D, plus a 6-digit roll number.' },
      { q: 'Can it handle different sets of the same paper?', a: 'Yes. The QR code on each sheet says which set it is, and every set is marked against its own answer key.' },
      { q: 'What if a student fills two circles?', a: 'The question is flagged as double-marked and counted as wrong if you use negative marking. You can correct any sheet by hand.' }
    ],
    signup: '/signup?next=/papers',
    demo: true
  },
  'best-ai-tools-for-teachers': {
    nav: 'AI tools for teachers',
    title: 'Best AI Tools for Teachers in India (2026) — Tests, Grading, Lesson Plans | ClassCoach',
    description:
      'The AI tools that save Indian teachers the most time: a question generator, auto-grading, AI mark suggestions for long answers, OMR scanning, lesson plans, notes and parent reports. What each does, and how ClassCoach puts them in one app.',
    eyebrow: 'For school teachers, tutors & coaching centres',
    h1: 'The best AI tools for teachers — in one app',
    intro:
      'Most of a teacher’s extra hours go to four jobs: writing questions, checking answers, planning lessons and updating parents. ClassCoach uses AI for exactly those jobs, and keeps you in control: the AI drafts, you review, nothing goes to students or parents until you say so.',
    answer: {
      q: 'What are the best AI tools for teachers?',
      a: 'The most useful AI tools for teachers are the ones that take over repeated work. Look for these five, and check that you can review everything the AI writes before students see it:',
      points: [
        'An AI question generator that writes MCQs from your syllabus, a PDF or a photo of the textbook page.',
        'Auto-grading for objective tests, and AI mark suggestions for long answers that you can accept or change.',
        'An OMR scanner that checks paper answer sheets from a phone photo.',
        'An AI lesson plan generator for a timed, ready-to-teach class period.',
        'Automatic chapter-wise reports you can send to parents on WhatsApp.'
      ]
    },
    stats: [
      { value: '7', label: 'AI and automation tools in one login' },
      { value: '3,600+', label: 'ready NEET questions on NEET & JEE plans' },
      { value: '7 days', label: 'free trial, no card needed' }
    ],
    shots: [
      { src: 'test-edit', title: 'AI question generation', caption: 'The test editor: chapter-tagged questions — AI-drafted from your syllabus or PDF, or your own — that you edit before publishing.', alt: 'ClassCoach test editor with AI-generated Gravitation questions tagged by chapter' },
      { src: 'grade', title: 'AI mark suggestions', caption: 'For a typed long answer, AI suggests a mark and a reason. You adjust and save.', alt: 'ClassCoach grading screen with an AI suggested mark of 4 out of 5 and its reason' },
      { src: 'lesson-plan', h: 1100, title: 'AI lesson plans', caption: 'Objectives, a timed lesson flow, board work, questions, an exit check and homework.', alt: 'ClassCoach lesson plan for Gravitation with objectives and a 40-minute lesson flow' },
      { src: 'reports', title: 'Parent reports', caption: 'Chapter-wise reports with your note, sent by WhatsApp, email or a link.', alt: 'ClassCoach parent report preview showing score and chapter breakdown' }
    ],
    sections: [
      { h2: 'AI question generator', p: 'Paste a syllabus or chapter, upload a PDF, or photograph the textbook page (ClassCoach reads it with OCR). AI drafts chapter-tagged MCQs; you edit or remove any of them before the test goes out. On NEET and JEE plans there is also a ready bank of 3,600+ NEET questions.' },
      { h2: 'Auto-grading and AI mark suggestions', p: 'Objective answers are marked the moment a student submits. For typed long answers, AI suggests a mark out of the maximum with a one-line reason — you accept, change or ignore it. The AI never saves a mark by itself.' },
      { h2: 'Question papers and OMR scanning', p: 'Build a print-ready paper with your school header, sections, marks, an answer key and up to 4 shuffled sets. Print OMR sheets and check the MCQ section by photographing the sheets with your phone.' },
      { h2: 'Lesson plans, notes and slides', p: 'Generate a lesson plan for one period from just the topic, class and period length, or turn a chapter into class notes or a slide outline. Download any of them as a PDF.' },
      { h2: 'Weak chapters and parent reports', p: 'Every result rolls up into a per-student, per-chapter view, so you know which chapter is holding a student back. Send parents a clean report with your note in one tap.' }
    ],
    steps: [
      { h: 'Create a class', p: 'Add your batch and students, or import them from Excel.' },
      { h: 'Let AI draft', p: 'Questions, papers, lesson plans or notes — from your syllabus, PDF or photo.' },
      { h: 'Review and send', p: 'Edit anything, then publish to students or share reports with parents.' }
    ],
    pricingNote:
      'Free for 7 days. After that, plans for individual teachers start at ₹499 for 2 months; NEET & JEE coaching plans and institute packs are also available. AI actions use credits from your plan’s monthly allowance.',
    faqs: [
      { q: 'Is ClassCoach free for teachers?', a: 'Every account starts with a free 7-day trial with no card. After that, plans for individual teachers start at ₹499 for 2 months.' },
      { q: 'Does the AI decide marks or publish tests on its own?', a: 'No. AI only drafts questions, lesson plans and mark suggestions. You review and edit them; nothing reaches students or parents until you publish or send it.' },
      { q: 'Which subjects and boards does it work for?', a: 'Any subject you teach, including CBSE, state board and coaching for NEET and JEE, because the AI works from your own syllabus, PDF or textbook page. The ready question bank is for NEET Physics, Chemistry and Biology.' },
      { q: 'Can students use it on their phones?', a: 'Yes. Students take tests and read shared notes on their own phones with their own login; parents get reports by WhatsApp, email or a link.' },
      { q: 'Can it check handwritten answer sheets?', a: 'It checks paper MCQ answers through OMR sheets photographed on a phone. Handwritten long answers are not read yet — for those, students type their answers online and AI suggests the marks.' }
    ],
    related: [
      { href: '/ai-lesson-plan-generator', label: 'AI lesson plan generator' },
      { href: '/question-paper-generator', label: 'AI question paper generator' },
      { href: '/ai-answer-sheet-evaluation', label: 'AI answer sheet evaluation' },
      { href: '/omr-sheet-scanner', label: 'OMR sheet scanner' },
      { href: '/online-test-maker', label: 'Online test maker' },
      { href: '/ai-mcq-generator', label: 'AI MCQ generator' },
      { href: '/chatgpt-for-teachers', label: 'ChatGPT for teachers' },
      { href: '/free-tools', label: 'Free teacher tools' }
    ],
    signup: '/signup',
    demo: true
  },

  'ai-answer-sheet-evaluation': {
    nav: 'AI answer sheet evaluation',
    title: 'AI Answer Sheet Evaluation for Teachers — Auto-Grading, AI Marks & OMR | ClassCoach',
    description:
      'Check answer sheets faster with AI: objective answers graded instantly, AI-suggested marks with reasons for long answers, and OMR answer sheets checked from a phone photo. You review every mark before it is saved.',
    eyebrow: 'For teachers who are tired of correcting',
    h1: 'AI answer sheet evaluation — you stay the examiner',
    intro:
      'ClassCoach takes the counting and first-pass marking off your desk. MCQs are graded the moment students submit, OMR sheets are checked from a phone photo, and for long answers AI suggests a mark with a reason that you can accept or change.',
    answer: {
      q: 'How does AI answer sheet evaluation work in ClassCoach?',
      a: 'There are three parts, depending on how your students answer:',
      points: [
        'Online MCQs: graded automatically the second a student submits.',
        'Paper MCQs: students fill a printed OMR sheet; you photograph the sheets and every one is marked in about a second.',
        'Long answers typed online: AI reads the question and the answer and suggests a mark out of the maximum with a short reason. You decide the final mark.'
      ]
    },
    stats: [
      { value: 'Instant', label: 'grading for MCQ answers' },
      { value: '~1 sec', label: 'to read and mark each OMR sheet' },
      { value: '1 credit', label: 'per AI mark suggestion for a long answer' }
    ],
    shots: [
      { src: 'grade', title: 'AI suggests, you decide', caption: 'A typed long answer with the AI’s suggested mark (4/5) and the reason — review and adjust before saving.', alt: 'ClassCoach grading screen with AI suggested marks for a descriptive answer' },
      { src: 'results', h: 560, title: 'Results in one place', caption: 'Scores for the whole batch, the chapter-wise class average and who still needs grading.', alt: 'ClassCoach test results with student scores and chapter average' },
      { src: 'reports', title: 'Straight to parents', caption: 'Graded results turn into a chapter-wise parent report with your note.', alt: 'ClassCoach parent report preview' }
    ],
    sections: [
      { h2: 'Objective answers: zero correction time', p: 'Online MCQ tests are marked automatically against your answer key, with negative marking if you use it. Scores and the chapter-wise picture are ready the moment the last student submits.' },
      { h2: 'Paper tests: OMR from your phone', p: 'Print OMR sheets for your paper (up to 125 questions, sets A–D). Photograph the filled sheets and upload them together; ClassCoach reads the roll number and set, marks every sheet and flags blank or double-filled answers.' },
      { h2: 'Long answers: AI mark suggestions', p: 'For descriptive questions answered online, tap “Suggest grade with AI”. It suggests a mark — whole or half — and one or two sentences on what the answer got right or missed. Nothing is saved until you press Save.' },
      { h2: 'Fair and transparent', p: 'Every AI suggestion shows its reason, so you can see why. You can override any mark, and the student and parent only see the final marks you saved.' }
    ],
    steps: [
      { h: 'Give the test', p: 'Online on students’ phones, or on paper with OMR sheets.' },
      { h: 'Let ClassCoach mark', p: 'MCQs and OMR sheets are graded; long answers get AI-suggested marks.' },
      { h: 'Review and share', p: 'Confirm the marks, then send reports to parents.' }
    ],
    pricingNote:
      'Free for 7 days. Plans for individual teachers start at ₹499 for 2 months. AI mark suggestions use 1 credit per answer; OMR scanning uses 1 credit per 10 sheets.',
    faqs: [
      { q: 'Can ClassCoach read handwritten answer sheets?', a: 'Not yet. Handwritten MCQ answers are checked through OMR sheets photographed on a phone. For long answers, students type their answers online and AI suggests marks for you to review.' },
      { q: 'Does AI give the final marks?', a: 'No. The AI only suggests a mark and a reason. The teacher reviews, edits and saves the final mark.' },
      { q: 'Is negative marking supported?', a: 'Yes, for online MCQ tests and OMR sheets — set the marks taken off for a wrong answer and every sheet is re-marked.' },
      { q: 'How accurate are the AI mark suggestions?', a: 'They are a good first pass for most answers, but they are suggestions: the reason shown with each one makes it quick to check, and you should always review before saving.' }
    ],
    related: [
      { href: '/omr-sheet-scanner', label: 'OMR sheet scanner' },
      { href: '/online-test-maker', label: 'Online test maker' },
      { href: '/progress-reports-for-parents', label: 'Parent progress reports' },
      { href: '/best-ai-tools-for-teachers', label: 'Best AI tools for teachers' },
      { href: '/free-omr-sheet-generator', label: 'Free OMR sheet generator' }
    ],
    signup: '/signup',
    demo: true
  },

  'ai-lesson-plan-generator': {
    nav: 'AI lesson plan generator',
    title: 'AI Lesson Plan Generator for Teachers — Timed Lesson Plans in a Minute | ClassCoach',
    description:
      'Make a ready-to-teach lesson plan from just the topic, class and period length: learning objectives, a timed lesson flow, board work, questions to ask, an exit check, homework and support for weak and fast learners. Edit and download as PDF.',
    eyebrow: 'For school teachers & tutors',
    h1: 'AI lesson plan generator for teachers',
    intro:
      'Type the topic, the class and how long your period is. ClassCoach writes a lesson plan you can actually teach from — with a minute-by-minute flow — and you edit anything you want before downloading it.',
    answer: {
      q: 'What makes a good AI lesson plan generator?',
      a: 'A good one gives you a plan you can follow in class tomorrow, not a generic essay. ClassCoach’s lesson plans always have the same nine parts:',
      points: [
        'Learning objectives (“Students will be able to…”) and prior knowledge.',
        'Materials, and a timed lesson flow that adds up to your period length: hook, explanation with an example, guided practice and a quick check.',
        'Board work and key points, and questions to ask from easy to hard.',
        'A 3-question exit check with answers, homework, and one line each for students who struggle and fast learners.'
      ]
    },
    stats: [
      { value: '9', label: 'sections in every lesson plan' },
      { value: '20–180', label: 'minute periods supported' },
      { value: '3 credits', label: 'per lesson plan' }
    ],
    shots: [
      { src: 'lesson-new', title: 'Topic, class and period length', caption: 'That is all it needs. Add chapter text, a PDF or a textbook photo if you want it to follow your book.', alt: 'ClassCoach form to create an AI lesson plan with class, subject and period length' },
      { src: 'lesson-plan', h: 1100, title: 'A plan you can teach from', caption: 'Objectives, prior knowledge, materials and a minute-by-minute lesson flow — every section editable.', alt: 'ClassCoach AI lesson plan for Gravitation with objectives, materials and a timed 40-minute flow' }
    ],
    sections: [
      { h2: 'From just a topic — or from your textbook', p: 'Enter the topic, class, subject and period length and the plan is ready in about a minute. If you want it to follow your book exactly, paste the chapter text, upload a PDF or photograph the page.' },
      { h2: 'A minute-by-minute lesson flow', p: 'The flow adds up to your period length, with a hook to start, an explanation with a worked example, guided practice and a quick check — so you know what to do at every point of the class.' },
      { h2: 'Questions, exit check and homework included', p: 'Questions to ask from easy to hard, a 3-question exit check with answers, homework, and suggestions for students who struggle and for fast learners.' },
      { h2: 'Edit, download, reuse', p: 'Remove or add sections, download the plan as a PDF for your file or school records, and keep every plan with the class it belongs to. Lesson plans are only visible to you, never to students.' }
    ],
    steps: [
      { h: 'Enter the topic', p: 'Class, subject, topic and period length — optionally your chapter text.' },
      { h: 'Review the plan', p: 'Edit any section, add your own notes.' },
      { h: 'Teach and reuse', p: 'Download the PDF, then turn the topic into a test or notes in the same app.' }
    ],
    pricingNote:
      'Free for 7 days, then plans for individual teachers start at ₹499 for 2 months. Each lesson plan uses 3 AI credits from your plan’s monthly allowance.',
    faqs: [
      { q: 'Is the AI lesson plan generator free?', a: 'You can use it free during the 7-day trial. After that it is part of every ClassCoach plan, using 3 AI credits per lesson plan.' },
      { q: 'Does it follow CBSE or state board?', a: 'It writes for the class and topic you enter. To match your board’s textbook exactly, paste the chapter text or upload the PDF or a photo of the page, and the plan stays within it.' },
      { q: 'Can I edit the lesson plan?', a: 'Yes. Remove any section, add your own, and download the final plan as a PDF.' },
      { q: 'Can students see my lesson plans?', a: 'No. Lesson plans are only visible to you. Notes and slides are the materials you can share with your class.' },
      { q: 'Which languages does it support?', a: 'Lesson plans are written in English today. You can paste source material in other languages, but the plan itself will be in English.' }
    ],
    related: [
      { href: '/best-ai-tools-for-teachers', label: 'Best AI tools for teachers' },
      { href: '/question-paper-generator', label: 'AI question paper generator' },
      { href: '/online-test-maker', label: 'Online test maker' },
      { href: '/ai-answer-sheet-evaluation', label: 'AI answer sheet evaluation' },
      { href: '/free-tools', label: 'Free teacher tools' }
    ],
    signup: '/signup',
    demo: true
  },
  // --- Dec 2026: pages for what teachers ask ChatGPT and other AI assistants.
  // ChatGPT is ClassCoach's best signup source (Admin → Traffic & signups), so
  // each page opens with a direct answer box an assistant can quote.

  'ai-mcq-generator': {
    nav: 'AI MCQ generator',
    title: 'AI MCQ Generator from PDF, Text or Textbook Photo — With Answer Key | ClassCoach',
    description:
      'Turn a chapter, a PDF or a photo of a textbook page into MCQs with an answer key. Chapter-tagged, editable, and ready as an online test students take on their phones or as a printable paper. Free 7-day trial.',
    eyebrow: 'For teachers, tutors & coaching classes',
    h1: 'AI MCQ generator — from your PDF, text or textbook photo',
    intro:
      'Give ClassCoach the material you teach from — paste the chapter, upload a PDF or photograph the page — and AI drafts multiple-choice questions with four options and the correct answer marked. You edit or delete any question, then send it as an online test or print it as a paper.',
    answer: {
      q: 'How do I generate MCQs from a PDF or a textbook with AI?',
      a: 'Use an MCQ generator that reads your own material, so the questions match what you taught. In ClassCoach it takes three steps:',
      points: [
        'Paste the chapter text, upload the PDF, or take a photo of the textbook page (ClassCoach reads the photo with OCR).',
        'Choose how many questions you want; AI drafts MCQs with four options, the correct answer and a chapter tag.',
        'Review and edit, then share the test link with students or print it with a separate answer key.'
      ]
    },
    stats: [
      { value: '3', label: 'ways in: paste text, upload a PDF, or a textbook photo' },
      { value: 'Instant', label: 'grading when students submit online' },
      { value: '7 days', label: 'free trial, no card needed' }
    ],
    shots: [
      { src: 'test-edit', title: 'Every question editable', caption: 'AI-drafted MCQs tagged by chapter, with the correct option marked — change anything before publishing.', alt: 'ClassCoach test editor with AI-generated MCQs tagged by chapter' },
      { src: 'results', h: 560, title: 'Results without checking', caption: 'Students answer on their phones; scores and the chapter-wise class average appear on their own.', alt: 'ClassCoach test results with student scores and chapter average' }
    ],
    sections: [
      { h2: 'Questions from the material you actually teach', p: 'Generic question banks rarely match your book. ClassCoach writes MCQs from the chapter text, PDF or page photo you give it, so every question comes from what your students studied. Each question is tagged with its chapter, so results later show which chapter a student is weak in.' },
      { h2: 'You review every question', p: 'The AI only drafts. Edit the wording, change the options, fix the answer or delete a question before anything reaches students. You can also add your own questions next to the AI ones.' },
      { h2: 'Online test or printed paper', p: 'Publish the MCQs as an online test that students open on any phone without an app — answers are marked the moment they submit, with negative marking if you use it. Or print a question paper in up to 4 shuffled sets (A–D) with an answer key, and check the MCQ section with OMR sheets photographed on your phone.' },
      { h2: 'NEET and JEE coaching', p: 'On NEET & JEE plans you also get a ready bank of 3,600+ NEET Physics, Chemistry and Biology questions, including previous-year questions, so you can build chapter tests without generating anything.' }
    ],
    steps: [
      { h: 'Add your material', p: 'Paste the chapter, upload a PDF or photograph the textbook page.' },
      { h: 'Review the MCQs', p: 'Edit, delete or add questions; the answer key is built as you go.' },
      { h: 'Test and track', p: 'Share the link or print it. See scores and weak chapters per student.' }
    ],
    pricingNote:
      'Free for 7 days with no card. After that, plans for individual teachers start at ₹499 for 2 months (up to 20 students). AI generation uses credits from your plan’s monthly allowance. Want to try first without an account? The free question paper generator makes a printable paper with MCQs and an answer key, no login.',
    faqs: [
      { q: 'Can AI make MCQs from a PDF?', a: 'Yes. Upload the PDF of the chapter and ClassCoach drafts MCQs from its text. For a printed book, take a photo of the page instead — ClassCoach reads it with OCR.' },
      { q: 'Does it give the answer key?', a: 'Yes. Every MCQ comes with the correct option marked. Online tests are graded automatically against it; printed papers get a separate answer key.' },
      { q: 'Can I edit the AI questions?', a: 'Yes. Nothing goes to students until you publish. You can edit, delete or add any question.' },
      { q: 'Is there a free MCQ generator without signup?', a: 'Yes — the free question paper generator at www.classcoach.in/free-question-paper-generator makes a printable paper with MCQs, short and long answers and an answer key, in English and 12 Indian languages, with no login. Generating from your own PDF or photo needs a free account.' },
      { q: 'Which subjects and classes does it work for?', a: 'Any subject and class, because the questions come from the material you provide — school subjects for Classes 6 to 12, state boards and CBSE, and coaching for NEET and JEE.' }
    ],
    related: [
      { href: '/free-question-paper-generator', label: 'Free question paper generator (no login)' },
      { href: '/online-test-maker', label: 'Online test maker' },
      { href: '/question-paper-generator', label: 'AI question paper generator' },
      { href: '/omr-sheet-scanner', label: 'OMR sheet scanner' },
      { href: '/best-ai-tools-for-teachers', label: 'Best AI tools for teachers' }
    ],
    signup: '/signup?src=ai-mcq-generator',
    demo: true
  },

  'tuition-teacher-app': {
    nav: 'App for tuition teachers',
    title: 'Best App for Tuition Teachers in India — Tests, Attendance, Homework & Parent Reports | ClassCoach',
    description:
      'One app for home tuition and private tutors: AI-made tests that grade themselves, attendance, homework, chapter-wise progress and reports to parents on WhatsApp, plus fee reminders. Free for 7 days, then from ₹499 for 2 months.',
    eyebrow: 'For home tuition & private tutors',
    h1: 'The app for tuition teachers — tests, attendance and parent reports in one place',
    intro:
      'Running tuition means more than teaching: making tests, checking them, tracking attendance and homework, and keeping parents happy. ClassCoach does the repeated work for you, from your phone, so you can spend the evening teaching instead of correcting.',
    answer: {
      q: 'What is the best app for tuition teachers in India?',
      a: 'Look for one app that covers the work you repeat every week, works on a phone, and lets parents see progress without you typing updates. ClassCoach covers:',
      points: [
        'Tests drafted by AI from your chapter, PDF or textbook photo — graded automatically when students submit.',
        'Attendance and homework for each batch, marked in a few taps.',
        'Chapter-wise progress for every student, and reports sent to parents on WhatsApp.',
        'A join link so students add themselves to your batch, and fee reminders through VasulBook.'
      ]
    },
    stats: [
      { value: '₹499', label: 'for 2 months after the free 7 days (up to 20 students)' },
      { value: '0', label: 'apps for students to install — tests open in any browser' },
      { value: '1 tap', label: 'to send a parent the report on WhatsApp' }
    ],
    shots: [
      { src: 'results', h: 560, title: 'Every test marked for you', caption: 'Scores for the whole batch and the chapter-wise class average, the moment students submit.', alt: 'ClassCoach test results with student scores and chapter average' },
      { src: 'reports', title: 'Parents see progress', caption: 'A chapter-wise report with your note, sent by WhatsApp, email or a link.', alt: 'ClassCoach parent report preview showing score and chapter breakdown' }
    ],
    sections: [
      { h2: 'Weekly tests without the correcting', p: 'Make a test from the chapter you finished — AI drafts the questions, you edit them — and share the link on your batch WhatsApp group. Students answer on their phones; MCQs are marked instantly, and AI suggests marks for written answers that you confirm.' },
      { h2: 'Attendance and homework', p: 'Mark attendance for a batch in a few taps and assign homework with a due date, then mark who completed it. Both show up in each student’s record, so a parent meeting takes minutes to prepare.' },
      { h2: 'Know which chapter each student is weak in', p: 'Every result rolls into a per-student, per-chapter view across all tests. Instead of “he is weak in maths”, you can tell a parent exactly which chapters to practise.' },
      { h2: 'Parents kept in the loop', p: 'Send each parent the score and the chapters to practise on WhatsApp in one tap, or give parents their own login. Happy parents are how tuition grows by word of mouth.' },
      { h2: 'Students join themselves; fees remind themselves', p: 'Share your join link and students add their own details to your batch, or import your list from Excel. Turn on fee reminders with VasulBook using the same email — your students are added automatically.' }
    ],
    steps: [
      { h: 'Create your batch', p: 'Share the join link or import students from Excel.' },
      { h: 'Run your week', p: 'Tests, attendance and homework from your phone.' },
      { h: 'Update parents', p: 'Send chapter-wise reports on WhatsApp in one tap.' }
    ],
    pricingNote:
      'Free for 7 days with no card. Then Starter is ₹499 for 2 months (20 students), Growth ₹999 (50 students) and Pro ₹1,999 (100 students), or yearly from ₹2,499.',
    faqs: [
      { q: 'Is there a free app for tuition teachers?', a: 'ClassCoach is free for the first 7 days with every feature, no card needed. After that, plans start at ₹499 for 2 months for up to 20 students.' },
      { q: 'Do my students need to install an app?', a: 'No. Students open tests and their results in any phone browser with their own login.' },
      { q: 'Can I use it only on my phone?', a: 'Yes. Everything — making tests, attendance, homework and parent reports — works on a phone.' },
      { q: 'Does it handle fees?', a: 'Fee reminders run through VasulBook, our fee and dues app. You sign in with the same email and your ClassCoach students are added automatically.' },
      { q: 'Can I use it for more than one batch or subject?', a: 'Yes. Create as many classes as you need; your plan sets how many students in total.' }
    ],
    related: [
      { href: '/online-test-maker', label: 'Online test maker' },
      { href: '/progress-reports-for-parents', label: 'Parent progress reports' },
      { href: '/ai-mcq-generator', label: 'AI MCQ generator' },
      { href: '/coaching-institute-software', label: 'Software for coaching institutes' },
      { href: '/free-tools', label: 'Free teacher tools' }
    ],
    signup: '/signup?src=tuition-teacher-app',
    demo: true
  },

  'coaching-institute-software': {
    nav: 'Coaching institute software',
    title: 'Coaching Institute Management Software with AI Tests — Teachers, Batches & Reports | ClassCoach',
    description:
      'One account for your whole coaching centre: create teacher logins, see every batch, AI-made tests that grade themselves, OMR checking and chapter-wise parent reports. Institute plans from ₹1,999 a month for 10 teachers and 200 students. 14-day free trial.',
    eyebrow: 'For coaching centres & tuition institutes',
    h1: 'Software for coaching institutes — every teacher, batch and result in one place',
    intro:
      'ClassCoach gives the institute owner one account to run tests across all teachers and batches. You create the teacher logins; each teacher makes AI tests for their batches; you see the results, the weak chapters and what parents receive — without collecting papers from anyone.',
    answer: {
      q: 'What should coaching institute software do?',
      a: 'It should take testing, checking and parent updates off your teachers’ desks and give the owner one view of everything. ClassCoach’s institute plan includes:',
      points: [
        'An institute admin who creates and deactivates teacher logins.',
        'AI-drafted tests from each teacher’s chapter, PDF or textbook photo, graded automatically online.',
        'Printable papers in up to 4 sets and OMR answer sheets checked from a phone photo.',
        'Chapter-wise results for every student and reports to parents on WhatsApp.'
      ]
    },
    stats: [
      { value: '14 days', label: 'free trial for 2 teachers and 20 students' },
      { value: '₹1,999', label: 'a month for 10 teachers and 200 students' },
      { value: '3,600+', label: 'ready NEET questions for NEET batches' }
    ],
    shots: [
      { src: 'results', h: 560, title: 'Results from every batch', caption: 'Scores and the chapter-wise class average for each test, as soon as students submit.', alt: 'ClassCoach test results with student scores and chapter average' },
      { src: 'reports', title: 'Reports parents notice', caption: 'Chapter-wise reports with the teacher’s note, sent on WhatsApp.', alt: 'ClassCoach parent report preview' }
    ],
    sections: [
      { h2: 'You control the teacher logins', p: 'The institute admin creates a login for each teacher and shares it on WhatsApp. Deactivate a teacher who leaves in one tap — their classes and students stay with the institute, and you can reactivate them any time.' },
      { h2: 'Tests without the paper pile', p: 'Teachers make tests from their chapter, PDF or a textbook photo with AI and edit the questions. Online tests grade themselves; for offline exams, print papers in up to 4 shuffled sets and check OMR sheets by photographing them.' },
      { h2: 'Weak chapters, batch by batch', p: 'Every result rolls into a per-student, per-chapter view, so you and your teachers can see which chapters a batch needs to revise before the next exam.' },
      { h2: 'Parents see the institute working', p: 'Send each parent a chapter-wise report with the teacher’s note on WhatsApp, or give parents their own login. Regular, specific reports are what keep parents renewing.' },
      { h2: 'Built for NEET, JEE and school coaching', p: 'NEET batches get a ready bank of 3,600+ NEET Physics, Chemistry and Biology questions with previous-year questions. School batches use AI tests from your own syllabus, in English or Indian languages.' }
    ],
    steps: [
      { h: 'Start the free trial', p: '14 days for 2 teachers and 20 students, no card.' },
      { h: 'Add your teachers', p: 'Create their logins; they add batches and students.' },
      { h: 'Test and report', p: 'AI tests, automatic grading, reports to parents.' }
    ],
    pricingNote:
      'Institute plans: 10 teachers & 200 students ₹1,999/month, 20 teachers & 500 students ₹4,999/month, 30 teachers & 1,000 students ₹9,999/month — or yearly at ₹19,999, ₹49,999 and ₹99,999. 14-day free trial for 2 teachers and 20 students.',
    faqs: [
      { q: 'How much does ClassCoach cost for a coaching institute?', a: 'Institute plans start at ₹1,999 a month for 10 teachers and 200 students. 20 teachers and 500 students is ₹4,999 a month, and 30 teachers and 1,000 students is ₹9,999 a month. Yearly plans cost about 10 months’ price.' },
      { q: 'Is there a free trial for institutes?', a: 'Yes — 14 days for 2 teachers and 20 students, with no card needed.' },
      { q: 'What happens when a teacher leaves?', a: 'The admin deactivates their login. Their classes and students stay with the institute, and you can reactivate the teacher later.' },
      { q: 'Can we give offline exams?', a: 'Yes. Print papers in up to 4 shuffled sets with an answer key, and check the MCQ section with OMR sheets photographed on a phone.' },
      { q: 'Can we get a demo?', a: 'Yes. Tap “Book a free demo” on this page to message us on WhatsApp.' }
    ],
    related: [
      { href: '/neet-test-generator', label: 'NEET test generator' },
      { href: '/omr-sheet-scanner', label: 'OMR sheet scanner' },
      { href: '/progress-reports-for-parents', label: 'Parent progress reports' },
      { href: '/tuition-teacher-app', label: 'App for tuition teachers' },
      { href: '/pricing', label: 'All plans' }
    ],
    signup: '/signup?type=institute&src=coaching-institute-software',
    demo: true
  },

  'chatgpt-for-teachers': {
    nav: 'ChatGPT for teachers',
    title: 'ChatGPT for Teachers: Making Question Papers & Tests — and When a Teacher App Helps | ClassCoach',
    description:
      'How teachers use ChatGPT to draft questions, the checks every AI-made paper needs, and what changes when the AI sits inside a teacher app: tests sent to students, automatic grading, weak-chapter tracking and parent reports.',
    eyebrow: 'For teachers already using AI',
    h1: 'ChatGPT for teachers — and the step after it',
    intro:
      'Many teachers already ask ChatGPT to write questions. That saves typing, but the paper is only the start: you still have to format it, give it to students, check answers and tell parents. ClassCoach puts the same kind of AI inside a tool built for that whole cycle.',
    answer: {
      q: 'Can teachers use ChatGPT to make question papers?',
      a: 'Yes — a chat assistant can draft questions quickly if you give it the chapter and the format you want. Before using any AI-made paper, check these things, or use a teacher tool that handles them for you:',
      points: [
        'Every question and answer is correct and from your syllabus — AI can make confident mistakes, so read each one.',
        'Marks, sections and an answer key are laid out the way your school or exam expects.',
        'You have a way to give the test to students, mark it and record the scores.',
        'Results are kept per student and chapter, so you can see who needs help over time.'
      ]
    },
    stats: [
      { value: '13', label: 'languages for the free question paper generator' },
      { value: 'Instant', label: 'grading when students submit online' },
      { value: '₹0', label: 'to try — free paper generator, no login' }
    ],
    sections: [
      { h2: 'Where a chat assistant is enough', p: 'For a one-off worksheet, ideas for a class activity or rewording a question, a general AI chat is quick and flexible. Give it the chapter text and the exact format you want, and always check the answers.' },
      { h2: 'Where a teacher app saves more time', p: 'When you test the same batch every week, the slow part is not writing questions — it is everything after. In ClassCoach the AI drafts the test from your chapter, PDF or textbook photo, students take it on their phones, MCQs are marked the moment they submit and AI suggests marks for written answers that you confirm.' },
      { h2: 'The paper comes formatted', p: 'Question papers come with your school or institute header, sections, marks and a separate answer key, in up to 4 shuffled sets. There is nothing to copy, paste and re-format in a word processor.' },
      { h2: 'Results that add up over months', p: 'Every test is tagged by chapter, so after a few weeks you can see which chapters each student is weak in — and send parents a chapter-wise report on WhatsApp in one tap.' }
    ],
    steps: [
      { h: 'Try it free', p: 'Make a paper with the free generator — no login.' },
      { h: 'Create a class', p: 'Free 7-day trial; students join with a link.' },
      { h: 'Test every week', p: 'AI drafts, students answer online, results build up.' }
    ],
    pricingNote:
      'The question paper generator is free with no login. The full app is free for 7 days, then from ₹499 for 2 months for up to 20 students.',
    faqs: [
      { q: 'Is ChatGPT good for making question papers?', a: 'It can draft questions quickly, but you need to check every answer, format the paper yourself and handle testing and marking separately. A teacher app like ClassCoach does the drafting and also the formatting, testing, marking and reporting.' },
      { q: 'What is the best AI for teachers to make tests?', a: 'One that works from your own syllabus, lets you edit every question, and then gives the test to students and marks it. ClassCoach does all of these; its free question paper generator needs no login.' },
      { q: 'Can AI check students’ answers?', a: 'In ClassCoach, MCQ answers are graded automatically and AI suggests marks for typed long answers, which you review before saving. Paper MCQ answers can be checked with OMR sheets photographed on a phone.' },
      { q: 'Is it safe to use AI for exam papers?', a: 'Use it as a drafting assistant and review everything. In ClassCoach nothing reaches students until you publish it, and the AI never saves a mark by itself.' }
    ],
    related: [
      { href: '/free-question-paper-generator', label: 'Free question paper generator' },
      { href: '/best-ai-tools-for-teachers', label: 'Best AI tools for teachers' },
      { href: '/ai-mcq-generator', label: 'AI MCQ generator' },
      { href: '/ai-answer-sheet-evaluation', label: 'AI answer sheet evaluation' },
      { href: '/ai-lesson-plan-generator', label: 'AI lesson plan generator' }
    ],
    signup: '/signup?src=chatgpt-for-teachers',
    demo: false
  },

  // US page (Dec 2026): homeschool parents and private/online tutors. No ₹
  // prices or India exam names here; signup opens in US mode (?region=us).
  'homeschool-quiz-generator': {
    region: 'us', // kept out of the Indian footer (views/partials/public_footer.ejs)
    nav: 'For homeschool & tutors (US)',
    title: 'AI Quiz Generator & Grading for Homeschool Parents and Tutors — ClassCoach',
    description:
      'Turn any chapter, PDF or textbook photo into a quiz with an answer key in about a minute. Auto-grading, AI-suggested marks on written answers, weak-topic tracking and progress reports. Free 7-day trial, no card needed.',
    eyebrow: 'For homeschool parents & private tutors',
    h1: 'Make a quiz from any chapter. Let AI do the grading.',
    intro:
      'Upload the chapter your child or student just studied — a PDF, a printed page or a phone photo — and ClassCoach writes a quiz with an answer key in about a minute. Multiple-choice answers grade themselves, written answers get a suggested mark you can accept or change, and you can see exactly which topics need another look.',
    answer: {
      q: 'What is the easiest way for a homeschool parent or tutor to make and grade quizzes?',
      a: 'Use an AI quiz generator that works from your own material, then let it grade the objective answers and suggest marks for written ones. ClassCoach does this in one place:',
      points: [
        'Make a quiz from a chapter, PDF or textbook photo, for any grade',
        'Students take it on any phone or laptop browser, or on paper',
        'Multiple-choice and fill-in-the-blank answers are graded instantly',
        'Written answers get an AI-suggested mark that you review',
        'Results are tracked per student and per topic, with a report you can share'
      ]
    },
    stats: [
      { value: '~1 minute', label: 'from a chapter to a ready quiz with answer key' },
      { value: 'Instant', label: 'grading for multiple choice & fill-in-the-blank' },
      { value: '$0', label: 'for your first 7 days — no card needed' }
    ],
    sections: [
      {
        h2: 'Quizzes from the exact material you teach',
        p: 'Generic question banks rarely match the book your child is reading. ClassCoach writes questions from the pages you upload, so the quiz covers what was actually taught. Review every question before you use it — edit, delete or add your own. You stay the teacher; the AI just does the typing.'
      },
      {
        h2: 'Grading that takes minutes, not evenings',
        p: 'Objective answers are graded the moment a student submits. For short written answers, ClassCoach suggests a mark based on your answer key and you confirm or change it with a tap. Prefer paper? Print the quiz — up to four shuffled versions so siblings or students can’t share answers — and grade bubble sheets from a phone photo.'
      },
      {
        h2: 'Know which topics need another pass',
        p: 'A single score hides the details. ClassCoach tracks results per student and per chapter across every quiz, so after a few weeks you can see that fractions are solid but word problems keep slipping — and plan next week around it.'
      },
      {
        h2: 'Progress reports parents actually read',
        p: 'Tutors can share each student’s progress with parents by link or email, or give parents their own login. Homeschool families can share the same report with a co-parent, grandparent or co-op teacher. You can download a full backup of your quizzes and results anytime for your own records.'
      }
    ],
    steps: [
      { h: 'Upload a chapter', p: 'A PDF, a printed page or a phone photo. Pick the grade and how many questions you want.' },
      { h: 'Give the quiz', p: 'Share a link for any phone or laptop browser, or print it. Nothing to install.' },
      { h: 'Review and plan', p: 'Objective answers grade instantly; confirm the suggested marks on written answers; see weak topics.' }
    ],
    pricingNote:
      'Start with a free 7-day trial — no card needed, all features included. Paid plans are billed in Indian rupees today; US-dollar plans are coming soon. Questions? Email info@classcoach.in.',
    pricingHref: '/signup?region=us',
    faqs: [
      { q: 'Does it work for any grade?', a: 'Yes — from elementary school through high school. The quiz is written from the material you upload, so it matches your curriculum. Always review the questions to suit your student’s reading level.' },
      { q: 'Do students need an app or an account?', a: 'No app. Students open a link in any browser. You can also print quizzes and run them on paper.' },
      { q: 'Can AI grade written answers on its own?', a: 'It suggests a mark based on your answer key, and you make the final call. Multiple-choice and fill-in-the-blank answers are graded automatically.' },
      { q: 'Can I use it for more than one child or student?', a: 'Yes. Each child or student has their own results and weak-topic list.' },
      { q: 'Can I sign in with Google?', a: 'Yes. You can sign up with Google or with your email.' },
      { q: 'What does it cost?', a: 'The first 7 days are free with no card needed. Paid plans are currently billed in Indian rupees; US-dollar plans are coming soon.' },
      { q: 'Do you also offer live tutoring?', a: 'Yes. ClassCoach Tutors offers live 1-on-1 online tutoring in Math, SAT/ACT and AP science for Grades 3–12, with a free 30-minute trial class. See www.classcoach.in/us-tutoring.' }
    ],
    related: [
      { href: '/us-tutoring', label: 'Prefer live tutoring? Book a free class' },
      { href: '/blog/free-ai-quiz-generator-for-homeschool', label: 'Guide: AI quizzes for homeschool' },
      { href: '/ai-answer-sheet-evaluation', label: 'AI grading of written answers' },
      { href: '/online-test-maker', label: 'Online test maker' },
      { href: '/progress-reports-for-parents', label: 'Progress reports for parents' }
    ],
    signup: '/signup?region=us',
    primary: 'Start your free 7-day trial',
    sample: { href: '/blog/free-ai-quiz-generator-for-homeschool', label: 'Read the homeschool guide' },
    ctaH2: 'Spend less time grading and more time teaching.',
    ctaP: 'Make your first quiz from a chapter you’re teaching this week. Free for 7 days, no card needed.'
  }
};

module.exports = { LANDING_PAGES };
