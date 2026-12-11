// Dummy data for a college's public demo (/<slug>/demo, e.g. /inspiria/demo):
// a sample counsellor dashboard, a sample student report and a class summary,
// shown to the college before it signs up. Every result goes through the real
// scoring code. Nothing here is stored, and the students are invented.
const { buildResult } = require('./scoring');
const { aptitudeList, interestList, traitList } = require('./items');

// Small fixed random generator, so the demo looks the same on every visit.
function rng(seed) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

function answers(rnd, apt, intr, tr) {
  const a = {};
  aptitudeList().forEach((it) => {
    a[it.id] = rnd() < (apt[it.area] || 0.55) ? String(it.a) : String((Number(it.a) + 1) % 4);
  });
  interestList().forEach((it) => {
    const m = intr[it.type] || 2.5;
    a[it.id] = String(Math.max(1, Math.min(5, Math.round(m + (rnd() - 0.5) * 1.4))));
  });
  traitList().forEach((it) => {
    let v = Math.max(1, Math.min(5, Math.round((tr[it.trait] || 3.5) + (rnd() - 0.5))));
    if (it.rev) v = 6 - v;
    a[it.id] = String(v);
  });
  return a;
}

const STUDENTS = [
  { n: 'Ananya Roy', ph: '98300 41562', school: 'Siliguri Model High School', st: 'com_m', asp: 'digital marketing', lead: 'counselled', note: 'Visiting campus Saturday',
    apt: { verbal: 0.9, numerical: 0.5, logical: 0.75, spatial: 0.45 }, intr: { E: 4.8, A: 4.4, I: 3.8, S: 2.2, C: 2.4, R: 1.8 }, tr: { sociability: 3.2, curiosity: 4.6 } },
  { n: 'Rohan Gurung', ph: '97330 18820', school: 'Darjeeling Public School', st: 'pcm', asp: 'software developer', lead: 'applied', note: 'Applied — BCA AI & ML',
    apt: { verbal: 0.6, numerical: 0.85, logical: 0.9, spatial: 0.7 }, intr: { I: 4.7, C: 3.8, R: 3.2, E: 2.6, A: 2.4, S: 2.2 }, tr: { curiosity: 4.6, discipline: 4 } },
  { n: 'Priya Sharma', ph: '90510 77314', school: 'Siliguri Girls High School', st: 'hum', asp: 'fashion designer', lead: 'contacted', note: 'Parents want a call',
    apt: { verbal: 0.7, numerical: 0.45, logical: 0.55, spatial: 0.85 }, intr: { A: 4.8, E: 3.8, S: 3, R: 2.6, I: 2.4, C: 2 }, tr: { curiosity: 4.5 } },
  { n: 'Sahil Agarwal', ph: '94340 25098', school: 'Jalpaiguri Zilla School', st: 'com', asp: 'CA', lead: 'admitted', note: 'Admitted — BBA ATA',
    apt: { verbal: 0.6, numerical: 0.9, logical: 0.75, spatial: 0.4 }, intr: { C: 4.7, E: 3.6, I: 3, S: 2.4, A: 1.8, R: 2 }, tr: { discipline: 4.7 } },
  { n: 'Tsering Lepcha', ph: '86170 90433', school: 'Kalimpong Higher Secondary', st: 'hum', asp: 'hotel manager', lead: 'new', note: '',
    apt: { verbal: 0.75, numerical: 0.55, logical: 0.5, spatial: 0.5 }, intr: { S: 4.7, E: 4.2, A: 3, R: 2.6, C: 3, I: 2.2 }, tr: { sociability: 4.7, empathy: 4.5, composure: 4.2 } },
  { n: 'Arjun Das', ph: '79080 66217', school: 'Siliguri Boys High School', st: 'pcm', asp: 'animation', lead: 'new', note: '',
    apt: { verbal: 0.6, numerical: 0.7, logical: 0.7, spatial: 0.9 }, intr: { A: 4.6, I: 3.8, R: 3.4, E: 2.6, S: 2.2, C: 2.2 }, tr: { curiosity: 4.4 } },
  { n: 'Megha Thapa', ph: '96350 14482', school: 'Mirik Higher Secondary', st: 'pcb', asp: 'not sure yet', lead: 'contacted', note: 'Interested in hospital management',
    apt: { verbal: 0.7, numerical: 0.65, logical: 0.6, spatial: 0.5 }, intr: { S: 4.5, E: 3.9, I: 3.6, C: 3.4, A: 2.4, R: 2 }, tr: { empathy: 4.7 } },
  { n: 'Karan Mittal', ph: '98320 55107', school: 'Delhi Public School Siliguri', st: 'com_m', asp: 'own business', lead: 'counselled', note: 'Family business — wants Entrepreneurship',
    apt: { verbal: 0.7, numerical: 0.75, logical: 0.7, spatial: 0.5 }, intr: { E: 4.9, C: 3.4, A: 3, I: 3, S: 2.8, R: 2.2 }, tr: { sociability: 4.4, composure: 4.3 } },
  { n: 'Sneha Pradhan', ph: '70010 32984', school: 'Holy Child School', st: 'pcmb', asp: 'cyber security', lead: 'new', note: '',
    apt: { verbal: 0.65, numerical: 0.8, logical: 0.85, spatial: 0.6 }, intr: { I: 4.6, C: 4.2, R: 3, E: 2.6, A: 2.2, S: 2.4 }, tr: { discipline: 4.5, composure: 4.2 } },
  { n: 'Ritika Sarkar', ph: '83480 61273', school: 'Nirmala Convent', st: 'hum', asp: 'cabin crew', lead: 'applied', note: 'Applied — BBA Aviation',
    apt: { verbal: 0.8, numerical: 0.5, logical: 0.55, spatial: 0.5 }, intr: { S: 4.6, E: 4.4, A: 3.4, C: 3, R: 2.4, I: 2.2 }, tr: { sociability: 4.8, composure: 4.5 } }
];

// The Standard report's AI write-up for the first student (what a college sees
// in the sample report).
const SAMPLE_AI = {
  summary:
    'Ananya is a confident communicator with strong verbal reasoning and a clear pull towards leading, persuading and creating. She enjoys ideas that reach people — campaigns, content and new ventures — more than routine paperwork. Programmes that mix business thinking with creativity suit her best.',
  strengths: ['Excellent verbal reasoning — writes and speaks clearly', 'Strong enterprising interest: enjoys leading, pitching and persuading', 'High curiosity — keeps up with trends and learns new tools quickly'],
  toDevelop: ['Build comfort with numbers for marketing analytics', 'Strengthen logical reasoning with short daily puzzles'],
  recommendations: [
    { name: 'BBA Digital Marketing', why: 'Her verbal score and enterprising interest are exactly what digital marketing needs: crafting messages that move people. Her creative streak will help with content, social media and brand campaigns.', nextSteps: ['Ask the counsellor about live projects in the programme', 'Start a small Instagram or blog page on a topic she loves', 'Try a free online digital marketing module before classes begin'] },
    { name: 'BBA Entrepreneurship', why: 'She scores high on leading and starting things, and her curiosity fits the idea-to-business journey. A strong option if she wants to build her own venture.', nextSteps: ['Talk to the counsellor about incubation support', 'Note down two business ideas and discuss them with family'] },
    { name: 'B.Sc. in Fashion Design and Management', why: 'Her artistic interest is high, and the management side of this programme uses her business strengths too. A good choice if fashion excites her more than marketing.', nextSteps: ['Visit the design studio on campus', 'Look at a few fashion brand campaigns and note what she likes'] }
  ],
  aboutGoal: 'Ananya wants to work in digital marketing, and the test agrees — it is her top match. BBA Digital Marketing is a direct path to that goal.',
  parentNote:
    "Ananya's results show a clear, consistent picture: she is a strong communicator who enjoys creative business work. Her goal and her test results point the same way, which is a very good sign. Encourage her to explore the programme with the admissions counsellor and to start building a small portfolio of her own content.",
  studyTips: ['Learn by doing — short projects work better than long theory sessions', 'Keep a weekly ideas journal for campaigns and content', 'Pair up with a numbers-strong friend to practise analytics']
};

const cache = {};

// { batch, attempts } shaped like the real rows the career views expect.
function collegeDemo(college) {
  if (cache[college.key]) return cache[college.key];
  const batch = {
    id: 0,
    title: 'Admissions 2027 — Course-Fit Test (sample data)',
    school: college.name,
    level: '12',
    tier: 'standard',
    language: 'English',
    code: 'DEMO',
    catalog: college.key,
    notify_email: `admissions@${college.emailDomains[0] || 'college.edu.in'}`,
    open: 1
  };
  const rnd = rng(7);
  const now = Date.now();
  const attempts = STUDENTS.map((s, i) => {
    const result = buildResult('12', { current_stream: s.st, aspiration: s.asp }, answers(rnd, s.apt, s.intr, s.tr), college);
    const at = new Date(now - (i + 1) * 4.5 * 3600e3).toISOString().slice(0, 19).replace('T', ' ');
    return {
      id: i + 1,
      token: `demo-${i + 1}`,
      student_name: s.n,
      section: s.school,
      roll_no: '',
      current_stream: s.st,
      aspiration: s.asp,
      parent_phone: '',
      student_phone: s.ph,
      student_email: '',
      language: 'English',
      status: 'done',
      result_json: JSON.stringify(result),
      result,
      top_key: result.top[0] ? result.top[0].key : null,
      needs_counselling: result.needsCounselling ? 1 : 0,
      ai_status: 'ready',
      ai_json: i === 0 ? JSON.stringify(SAMPLE_AI) : null,
      started_at: at,
      submitted_at: at,
      lead_status: s.lead,
      lead_note: s.note
    };
  });
  cache[college.key] = { batch, attempts, ai: SAMPLE_AI };
  return cache[college.key];
}

module.exports = { collegeDemo };
