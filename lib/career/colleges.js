// College course-fit catalogues for the career test.
//
// A college that buys the career test for its admissions can have the
// report rank ITS OWN programmes instead of the general career fields.
// Each college gets:
//   - its own public page (www.classcoach.in/<slug>) that opens its latest open
//     assessment, branded with the college name — also embeddable on the
//     college's website (see public/course-finder.js),
//   - programmes ranked with the same weights as lib/career/catalog.js
//     (aptitude: verbal numerical logical spatial; interests: R I A S E C;
//     work style: discipline curiosity sociability empathy composure),
//   - an email alert to its admissions team for every finished test.
//
// To add a college: copy the `inspiria` block, give it a new key/slug and
// programme list. To switch an assessment to a college list, use
// Admin → Career test seats → "College course list".
//
// Eligibility: `streams` lists the Class 12 stream codes (catalog.js
// CLASS12_STREAMS) that may enter a programme. Until the college confirms its
// rules every programme is open to all streams and `needs` says to confirm
// with admissions — update both when the college sends its eligibility list.

const ALL = ['pcb', 'pcm', 'pcmb', 'com_m', 'com', 'hum', 'voc'];
const CONFIRM = 'Class 12 pass — the Inspiria admissions team will confirm the exact eligibility';

const COLLEGES = {
  inspiria: {
    key: 'inspiria',
    slug: 'inspiria',
    name: 'Inspiria Knowledge Campus',
    shortName: 'Inspiria',
    city: 'Siliguri',
    color: '#123F6B',
    website: 'https://inspiria.edu.in',
    applyUrl: 'https://inspiria.edu.in',
    admissionsPhone: '+91 89007 55550',
    admissionsWhatsApp: '918900755550',
    emailDomains: ['inspiria.edu.in'],
    tagline: 'Find your right course at Inspiria',
    programmes: [
      // School of Management
      {
        key: 'bba_bm', name: 'BBA – Business Management', school: 'School of Management',
        w: { E: 0.35, C: 0.1, S: 0.1, verbal: 0.15, numerical: 0.15, logical: 0.15, sociability: 0.05 },
        careers: 'Business manager, operations executive, sales and business development, management trainee, MBA later',
        kw: ['business', 'manager', 'management', 'mba', 'bba', 'corporate']
      },
      {
        key: 'bba_ent', name: 'BBA Entrepreneurship', school: 'School of Management',
        w: { E: 0.5, A: 0.1, logical: 0.15, numerical: 0.1, curiosity: 0.1, sociability: 0.05 },
        careers: 'Start your own business, family business growth, startup roles, business consultant',
        kw: ['entrepreneur', 'startup', 'own business', 'family business', 'founder']
      },
      {
        key: 'bba_ata', name: 'BBA Accountancy, Taxation & Auditing', school: 'School of Management',
        w: { C: 0.4, numerical: 0.3, logical: 0.15, E: 0.05, discipline: 0.1 },
        careers: 'Accountant, tax consultant, audit associate, finance executive, banking, CA / CMA path',
        kw: ['account', 'tax', 'audit', 'ca', 'chartered', 'finance', 'bank', 'cma']
      },
      {
        key: 'bba_hm', name: 'BBA Hospital Management', school: 'School of Management',
        w: { S: 0.3, E: 0.25, C: 0.15, verbal: 0.1, logical: 0.1, empathy: 0.1 },
        careers: 'Hospital administrator, healthcare operations, patient services manager, health insurance',
        kw: ['hospital', 'healthcare', 'health', 'medical', 'doctor', 'nurse']
      },
      {
        key: 'bba_gb', name: 'BBA Global Business', school: 'School of Management',
        w: { E: 0.35, verbal: 0.2, S: 0.1, numerical: 0.1, logical: 0.1, A: 0.05, curiosity: 0.1 },
        careers: 'International trade, export-import, global marketing, multinational companies, study abroad',
        kw: ['international', 'global', 'abroad', 'export', 'import', 'foreign']
      },
      {
        key: 'bba_sm', name: 'BBA Sports Management', school: 'School of Management',
        w: { E: 0.3, R: 0.25, S: 0.2, verbal: 0.1, numerical: 0.05, sociability: 0.1 },
        careers: 'Sports event manager, team and league operations, sports marketing, fitness business',
        kw: ['sport', 'cricket', 'football', 'athlete', 'fitness', 'game', 'player']
      },
      {
        key: 'bba_dm', name: 'BBA Digital Marketing', school: 'School of Management',
        w: { E: 0.3, A: 0.25, verbal: 0.2, I: 0.1, logical: 0.1, curiosity: 0.05 },
        careers: 'Digital marketer, social media manager, SEO / ads specialist, content strategist, brand manager',
        kw: ['marketing', 'digital', 'social media', 'influencer', 'youtuber', 'advertis', 'brand', 'content']
      },
      // School of Computing
      {
        key: 'bca', name: 'BCA (Bachelor of Computer Application)', school: 'School of Computing',
        w: { logical: 0.35, numerical: 0.25, I: 0.2, C: 0.15, curiosity: 0.05 },
        careers: 'Software developer, web / app developer, IT support, system analyst, MCA later',
        kw: ['software', 'computer', 'coding', 'programmer', 'developer', 'it', 'bca', 'app', 'web']
      },
      {
        key: 'bca_aiml', name: 'BCA in Artificial Intelligence & Machine Learning', school: 'School of Computing',
        w: { logical: 0.3, numerical: 0.3, I: 0.3, curiosity: 0.1 },
        careers: 'AI / ML engineer (junior), data analyst, automation developer, AI product roles',
        kw: ['ai', 'artificial', 'machine learning', 'robot', 'ml']
      },
      {
        key: 'bca_dscs', name: 'BCA in Data Science & Cyber Security', school: 'School of Computing',
        w: { logical: 0.3, numerical: 0.25, I: 0.2, C: 0.2, composure: 0.05 },
        careers: 'Data analyst, cyber security analyst, ethical hacker, network security, business intelligence',
        kw: ['data', 'cyber', 'hack', 'security', 'analyst', 'network']
      },
      // School of Design and Media
      {
        key: 'bsc_media', name: 'B.Sc in Media Science', school: 'School of Design and Media',
        w: { verbal: 0.3, A: 0.3, E: 0.2, S: 0.1, sociability: 0.1 },
        careers: 'Journalist, news anchor, video producer, PR and corporate communication, content creator',
        kw: ['journalist', 'media', 'reporter', 'anchor', 'news', 'film', 'writer', 'youtuber', 'actor']
      },
      {
        key: 'bsc_interior', name: 'B.Sc. in Interior Designing', school: 'School of Design and Media',
        w: { A: 0.4, spatial: 0.35, R: 0.1, E: 0.05, curiosity: 0.1 },
        careers: 'Interior designer, space planner, furniture and decor design, set design, own design studio',
        kw: ['interior', 'home design', 'decor', 'architect', 'furniture']
      },
      {
        key: 'bsc_mag', name: 'B.Sc in Multimedia, Animation and Graphic Design', school: 'School of Design and Media',
        w: { A: 0.45, spatial: 0.3, I: 0.05, R: 0.05, logical: 0.05, curiosity: 0.1 },
        careers: 'Animator, graphic designer, VFX artist, UI / UX designer, game artist, video editor',
        kw: ['animation', 'animator', 'graphic', 'vfx', 'game', 'drawing', 'artist', 'editor', 'ui', 'ux']
      },
      {
        key: 'bsc_fashion', name: 'B.Sc. in Fashion Design and Management', school: 'School of Design and Media',
        w: { A: 0.4, spatial: 0.2, E: 0.2, S: 0.05, curiosity: 0.1, sociability: 0.05 },
        careers: 'Fashion designer, stylist, merchandiser, textile design, fashion brand / boutique owner',
        kw: ['fashion', 'designer', 'stylist', 'clothes', 'boutique', 'textile', 'model']
      },
      // School of Hospitality
      {
        key: 'bsc_hha', name: 'B.Sc in Hospitality and Hotel Administration', school: 'School of Hospitality',
        w: { S: 0.35, E: 0.25, R: 0.1, C: 0.1, verbal: 0.1, sociability: 0.1 },
        careers: 'Hotel manager, front office, food & beverage, chef / culinary, cruise lines, tourism',
        kw: ['hotel', 'chef', 'cook', 'hospitality', 'tourism', 'travel', 'restaurant', 'cruise']
      },
      {
        key: 'bba_aviation', name: 'BBA in Aviation Hospitality Services & Management', school: 'School of Hospitality',
        w: { S: 0.35, E: 0.25, verbal: 0.2, C: 0.1, composure: 0.1, sociability: 0.1 },
        careers: 'Cabin crew, airport ground staff, airline customer service, aviation operations',
        kw: ['cabin crew', 'air hostess', 'airline', 'airport', 'aviation', 'pilot', 'flight']
      }
    ].map((p) => ({ duration: '4 years', streams: ALL, needs: CONFIRM, ...p }))
  }
};

const getCollege = (key) => (key && COLLEGES[key]) || null;
const collegeBySlug = (slug) => Object.values(COLLEGES).find((c) => c.slug === String(slug || '').toLowerCase()) || null;
const collegeList = () => Object.values(COLLEGES);

// Teachers who may switch their own assessment to a college list: anyone
// with the college's email domain, or an email listed in
// CAREER_COLLEGE_ACCESS (e.g. "inspiria:counsellor@gmail.com,head@gmail.com").
function collegesFor(teacher) {
  if (!teacher) return [];
  const email = String(teacher.email || '').toLowerCase();
  const extra = {};
  String(process.env.CAREER_COLLEGE_ACCESS || '')
    .split(';')
    .forEach((part) => {
      const [k, list] = part.split(':');
      if (k && list) extra[k.trim()] = list.split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);
    });
  return collegeList().filter(
    (c) => c.emailDomains.some((d) => email.endsWith('@' + d)) || (extra[c.key] || []).includes(email)
  );
}

module.exports = { COLLEGES, getCollege, collegeBySlug, collegeList, collegesFor };
