// Search pages for "class X subject question paper generator" and
// "<language> question paper generator" searches. Each page embeds the free
// generator (routes/freeTools.js) pre-filled for that class / subject /
// language, with a worked sample question, so it is useful on its own and
// not a thin doorway page. Rendered by views/seo_paper.ejs, listed in
// /sitemap.xml and linked from /question-paper-generator.
//
// Sample questions are standard textbook facts; check any edit carefully.

const S = (q, options, correct) => ({ q, options, correct });

const SUBJECTS = {
  maths: { name: 'Maths', long: 'Mathematics' },
  science: { name: 'Science', long: 'Science' },
  'social-science': { name: 'Social Science', long: 'Social Science (History, Geography, Civics, Economics)' },
  english: { name: 'English', long: 'English' },
  physics: { name: 'Physics', long: 'Physics' },
  chemistry: { name: 'Chemistry', long: 'Chemistry' },
  biology: { name: 'Biology', long: 'Biology' }
};

const SAMPLES = {
  '6-maths': S('What is the smallest whole number?', ['1', '0', '−1', '2'], 1),
  '6-science': S('Which of these is a good source of starch?', ['Potato', 'Milk', 'Egg', 'Fish'], 0),
  '6-social-science': S('Which is the largest continent?', ['Africa', 'Asia', 'Europe', 'Australia'], 1),
  '6-english': S('Choose the noun in the sentence: "The cat sat on the mat."', ['sat', 'on', 'cat', 'the'], 2),
  '7-maths': S('What is (−3) × (−4)?', ['−12', '12', '−7', '7'], 1),
  '7-science': S('Which gas do green plants take in for photosynthesis?', ['Oxygen', 'Nitrogen', 'Carbon dioxide', 'Hydrogen'], 2),
  '7-social-science': S('In which layer of the atmosphere do we live?', ['Stratosphere', 'Troposphere', 'Mesosphere', 'Thermosphere'], 1),
  '7-english': S('Pick the past tense of "go".', ['goed', 'gone', 'went', 'going'], 2),
  '8-maths': S('What is the square root of 144?', ['11', '12', '14', '16'], 1),
  '8-science': S('Which of these is a fossil fuel?', ['Wood', 'Coal', 'Sunlight', 'Wind'], 1),
  '8-social-science': S('The Battle of Plassey was fought in', ['1757', '1857', '1764', '1947'], 0),
  '8-english': S('Choose the correct article: "He is ___ honest man."', ['a', 'an', 'the', 'no article'], 1),
  '9-maths': S('Which of these is an irrational number?', ['0.5', '√2', '3/4', '7'], 1),
  '9-science': S('The SI unit of force is the', ['joule', 'watt', 'newton', 'pascal'], 2),
  '9-social-science': S('The French Revolution began in', ['1789', '1776', '1815', '1848'], 0),
  '9-english': S('Identify the adverb: "She sings beautifully."', ['She', 'sings', 'beautifully', 'none'], 2),
  '10-maths': S('The discriminant of x² − 4x + 4 = 0 is', ['0', '4', '8', '−4'], 0),
  '10-science': S('Which mirror is used as a rear-view mirror in vehicles?', ['Concave mirror', 'Convex mirror', 'Plane mirror', 'None of these'], 1),
  '10-social-science': S('Who was the first President of India?', ['Jawaharlal Nehru', 'Dr Rajendra Prasad', 'Sardar Vallabhbhai Patel', 'Dr B. R. Ambedkar'], 1),
  '10-english': S('Choose the correct reported speech: He said, "I am tired."', ['He said that he is tired.', 'He said that he was tired.', 'He said that I was tired.', 'He says he was tired.'], 1),
  '11-maths': S('How many subsets does a set with 3 elements have?', ['3', '6', '8', '9'], 2),
  '11-physics': S('The dimensional formula of velocity is', ['[M⁰LT⁻¹]', '[MLT⁻²]', '[M⁰L²T⁻¹]', '[ML⁰T⁻¹]'], 0),
  '11-chemistry': S('How many moles of water are there in 18 g of water?', ['0.5', '1', '2', '18'], 1),
  '11-biology': S('Which cell organelle is called the "powerhouse of the cell"?', ['Ribosome', 'Golgi body', 'Mitochondrion', 'Lysosome'], 2),
  '11-english': S('Choose the word closest in meaning to "benevolent".', ['Kind', 'Angry', 'Lazy', 'Proud'], 0),
  '12-maths': S('The derivative of sin x with respect to x is', ['−cos x', 'cos x', 'tan x', '−sin x'], 1),
  '12-physics': S('The SI unit of electric charge is the', ['ampere', 'volt', 'coulomb', 'ohm'], 2),
  '12-chemistry': S('Which of these is a colligative property?', ['Osmotic pressure', 'Density', 'Viscosity', 'Colour'], 0),
  '12-biology': S('In humans, fertilisation normally takes place in the', ['Uterus', 'Ovary', 'Fallopian tube', 'Cervix'], 2),
  '12-english': S('Choose the word opposite in meaning to "scarce".', ['Rare', 'Plentiful', 'Small', 'Costly'], 1)
};

const PAGES = {};
Object.keys(SAMPLES).forEach((key) => {
  const [cls, ...rest] = key.split('-');
  const subjKey = rest.join('-');
  const subj = SUBJECTS[subjKey];
  const slug = `class-${cls}-${subjKey}`;
  const label = `Class ${cls} ${subj.name}`;
  PAGES[slug] = {
    slug,
    kind: 'class',
    cls,
    subjKey,
    subject: subj.name,
    label,
    title: `${label} Question Paper Generator — Free, with Answer Key | ClassCoach`,
    h1: `${label} question paper generator`,
    description: `Make a Class ${cls} ${subj.name} question paper in about a minute: MCQs, short and long answer questions with an answer key and marking scheme. Free, no login, in English or 12 Indian languages.`,
    intro: `Type the Class ${cls} ${subj.long} chapters you have taught and get a printable question paper with MCQs, short and long answer questions, and a separate answer key with marking points. Questions follow the style of CBSE and state board papers, so you can use it for unit tests, half-yearly and revision tests.`,
    sample: SAMPLES[key],
    prefill: { className: cls, subject: subj.name, language: 'English' }
  };
});

const LANG_NOTES = {
  Tamil: 'Tamil medium schools and tuition centres, including Samacheer Kalvi (Tamil Nadu State Board) classes',
  Hindi: 'Hindi medium schools and coaching classes, including CBSE and Hindi-belt state boards',
  Telugu: 'Telugu medium schools in Andhra Pradesh and Telangana',
  Kannada: 'Kannada medium schools and tuition classes in Karnataka',
  Malayalam: 'Malayalam medium schools and tuition centres in Kerala',
  Marathi: 'Marathi medium schools and classes in Maharashtra',
  Bengali: 'Bengali medium schools in West Bengal and Tripura',
  Gujarati: 'Gujarati medium schools and tuition classes in Gujarat',
  Odia: 'Odia medium schools and tuition classes in Odisha, including BSE Odisha and CHSE classes',
  Punjabi: 'Punjabi medium schools and tuition classes in Punjab, including PSEB classes (Gurmukhi script)',
  Urdu: 'Urdu medium schools and madrasas across India, including Telangana, Maharashtra, Karnataka, Bihar and Uttar Pradesh boards',
  Assamese: 'Assamese medium schools and tuition centres in Assam, including SEBA and AHSEC classes'
};
// A short block in the language's own script (Search Console, Dec 2026: 483 of
// these pages' impressions came as Google "translated results", i.e. people
// searching in their own language). Checked for plain, teacher-style wording;
// ask a native speaker to look over any edit.
const NATIVE = {
  Hindi: { code: 'hi', h: 'हिंदी में प्रश्न पत्र बनाइए — मुफ़्त', p: 'कक्षा, विषय और अध्याय चुनिए। AI लगभग एक मिनट में पूरा प्रश्न पत्र हिंदी में लिख देता है: बहुविकल्पीय (MCQ), लघु उत्तरीय और दीर्घ उत्तरीय प्रश्न, साथ में उत्तर कुंजी। लॉगिन की ज़रूरत नहीं; प्रिंट करें या PDF में सेव करें।' },
  Tamil: { code: 'ta', h: 'தமிழில் வினாத்தாள் தயாரிக்கவும் — இலவசம்', p: 'வகுப்பு, பாடம், பாடப்பகுதிகளைத் தேர்ந்தெடுங்கள். சுமார் ஒரு நிமிடத்தில் AI முழு வினாத்தாளையும் தமிழில் எழுதித் தரும்: சரியான விடையைத் தேர்ந்தெடு (MCQ), சிறு வினா, பெரு வினா, விடைக் குறிப்புடன். உள்நுழைவு தேவையில்லை; அச்சிடலாம் அல்லது PDF ஆகச் சேமிக்கலாம்.' },
  Telugu: { code: 'te', h: 'తెలుగులో ప్రశ్నాపత్రం తయారు చేయండి — ఉచితం', p: 'తరగతి, సబ్జెక్టు, పాఠాలను ఎంచుకోండి. సుమారు ఒక నిమిషంలో AI పూర్తి ప్రశ్నాపత్రాన్ని తెలుగులో రాస్తుంది: బహుళైచ్ఛిక (MCQ), లఘు సమాధాన, వ్యాసరూప ప్రశ్నలు, జవాబుల కీతో సహా. లాగిన్ అవసరం లేదు; ప్రింట్ చేయండి లేదా PDF గా సేవ్ చేయండి.' },
  Kannada: { code: 'kn', h: 'ಕನ್ನಡದಲ್ಲಿ ಪ್ರಶ್ನೆ ಪತ್ರಿಕೆ ತಯಾರಿಸಿ — ಉಚಿತ', p: 'ತರಗತಿ, ವಿಷಯ ಮತ್ತು ಅಧ್ಯಾಯಗಳನ್ನು ಆಯ್ಕೆಮಾಡಿ. ಸುಮಾರು ಒಂದು ನಿಮಿಷದಲ್ಲಿ AI ಸಂಪೂರ್ಣ ಪ್ರಶ್ನೆ ಪತ್ರಿಕೆಯನ್ನು ಕನ್ನಡದಲ್ಲಿ ಬರೆಯುತ್ತದೆ: ಬಹು ಆಯ್ಕೆ (MCQ), ಕಿರು ಉತ್ತರ ಮತ್ತು ದೀರ್ಘ ಉತ್ತರ ಪ್ರಶ್ನೆಗಳು, ಉತ್ತರ ಸೂಚಿಯೊಂದಿಗೆ. ಲಾಗಿನ್ ಬೇಕಿಲ್ಲ; ಮುದ್ರಿಸಿ ಅಥವಾ PDF ಆಗಿ ಉಳಿಸಿ.' },
  Malayalam: { code: 'ml', h: 'മലയാളത്തിൽ ചോദ്യപേപ്പർ തയ്യാറാക്കാം — സൗജന്യം', p: 'ക്ലാസ്, വിഷയം, അധ്യായങ്ങൾ എന്നിവ തിരഞ്ഞെടുക്കുക. ഏകദേശം ഒരു മിനിറ്റിനുള്ളിൽ AI മുഴുവൻ ചോദ്യപേപ്പറും മലയാളത്തിൽ തയ്യാറാക്കും: ബഹുവികല്പ (MCQ), ഹ്രസ്വ ഉത്തര, ദീർഘ ഉത്തര ചോദ്യങ്ങൾ, ഉത്തരസൂചികയോടൊപ്പം. ലോഗിൻ ആവശ്യമില്ല; പ്രിന്റ് ചെയ്യാം അല്ലെങ്കിൽ PDF ആയി സേവ് ചെയ്യാം.' },
  Marathi: { code: 'mr', h: 'मराठीत प्रश्नपत्रिका तयार करा — मोफत', p: 'इयत्ता, विषय आणि धडे निवडा. सुमारे एका मिनिटात AI संपूर्ण प्रश्नपत्रिका मराठीत लिहून देते: बहुपर्यायी (MCQ), लघुत्तरी आणि दीर्घोत्तरी प्रश्न, उत्तरसूचीसह. लॉगिनची गरज नाही; प्रिंट करा किंवा PDF म्हणून सेव्ह करा.' },
  Bengali: { code: 'bn', h: 'বাংলায় প্রশ্নপত্র তৈরি করুন — বিনামূল্যে', p: 'শ্রেণি, বিষয় ও অধ্যায় বেছে নিন। প্রায় এক মিনিটে AI পুরো প্রশ্নপত্র বাংলায় লিখে দেয়: বহুনির্বাচনী (MCQ), সংক্ষিপ্ত ও রচনাধর্মী প্রশ্ন, উত্তরসংকেত সহ। লগইন লাগবে না; প্রিন্ট করুন বা PDF হিসেবে সেভ করুন।' },
  Gujarati: { code: 'gu', h: 'ગુજરાતીમાં પ્રશ્નપત્ર બનાવો — મફત', p: 'ધોરણ, વિષય અને પ્રકરણ પસંદ કરો. લગભગ એક મિનિટમાં AI આખું પ્રશ્નપત્ર ગુજરાતીમાં લખી આપે છે: બહુવિકલ્પ (MCQ), ટૂંકા અને લાંબા જવાબી પ્રશ્નો, જવાબો સાથે. લૉગિનની જરૂર નથી; પ્રિન્ટ કરો અથવા PDF તરીકે સેવ કરો.' },
  Odia: { code: 'or', h: 'ଓଡ଼ିଆରେ ପ୍ରଶ୍ନପତ୍ର ପ୍ରସ୍ତୁତ କରନ୍ତୁ — ମାଗଣା', p: 'ଶ୍ରେଣୀ, ବିଷୟ ଓ ଅଧ୍ୟାୟ ବାଛନ୍ତୁ। ପ୍ରାୟ ଏକ ମିନିଟରେ AI ସମ୍ପୂର୍ଣ୍ଣ ପ୍ରଶ୍ନପତ୍ର ଓଡ଼ିଆରେ ଲେଖିଦିଏ: ବହୁବିକଳ୍ପ (MCQ), ସଂକ୍ଷିପ୍ତ ଓ ଦୀର୍ଘ ଉତ୍ତରମୂଳକ ପ୍ରଶ୍ନ, ଉତ୍ତର ସହିତ। ଲଗଇନ୍ ଦରକାର ନାହିଁ; ପ୍ରିଣ୍ଟ କରନ୍ତୁ କିମ୍ବା PDF ଭାବେ ସେଭ୍ କରନ୍ତୁ।' },
  Punjabi: { code: 'pa', h: 'ਪੰਜਾਬੀ ਵਿੱਚ ਪ੍ਰਸ਼ਨ ਪੱਤਰ ਬਣਾਓ — ਮੁਫ਼ਤ', p: 'ਜਮਾਤ, ਵਿਸ਼ਾ ਅਤੇ ਅਧਿਆਇ ਚੁਣੋ। ਲਗਭਗ ਇੱਕ ਮਿੰਟ ਵਿੱਚ AI ਪੂਰਾ ਪ੍ਰਸ਼ਨ ਪੱਤਰ ਪੰਜਾਬੀ ਵਿੱਚ ਲਿਖ ਦਿੰਦਾ ਹੈ: ਬਹੁ-ਵਿਕਲਪੀ (MCQ), ਛੋਟੇ ਅਤੇ ਵੱਡੇ ਉੱਤਰ ਵਾਲੇ ਪ੍ਰਸ਼ਨ, ਉੱਤਰ ਕੁੰਜੀ ਸਮੇਤ। ਲੌਗਇਨ ਦੀ ਲੋੜ ਨਹੀਂ; ਪ੍ਰਿੰਟ ਕਰੋ ਜਾਂ PDF ਵਜੋਂ ਸੇਵ ਕਰੋ।' },
  Urdu: { code: 'ur', dir: 'rtl', h: 'اردو میں سوالیہ پرچہ بنائیں — مفت', p: 'جماعت، مضمون اور اسباق منتخب کریں۔ تقریباً ایک منٹ میں AI پورا سوالیہ پرچہ اردو میں لکھ دیتا ہے: کثیر انتخابی (MCQ)، مختصر اور طویل جوابی سوالات، جوابات کی کلید کے ساتھ۔ لاگ اِن کی ضرورت نہیں؛ پرنٹ کریں یا PDF کے طور پر محفوظ کریں۔' },
  Assamese: { code: 'as', h: 'অসমীয়াত প্ৰশ্নকাকত তৈয়াৰ কৰক — বিনামূলীয়া', p: 'শ্ৰেণী, বিষয় আৰু অধ্যায় বাছনি কৰক। প্ৰায় এক মিনিটতে AI-এ সম্পূৰ্ণ প্ৰশ্নকাকত অসমীয়াত লিখি দিয়ে: বহুবিকল্পী (MCQ), চমু আৰু দীঘল উত্তৰৰ প্ৰশ্ন, উত্তৰসহ। লগইনৰ প্ৰয়োজন নাই; প্ৰিণ্ট কৰক বা PDF হিচাপে ছেভ কৰক।' }
};
Object.keys(LANG_NOTES).forEach((lang) => {
  const slug = lang.toLowerCase();
  PAGES[slug] = {
    slug,
    kind: 'language',
    language: lang,
    label: `${lang} question paper generator`,
    title: `${lang} Question Paper Generator — Free AI Tool for ${lang} Medium | ClassCoach`,
    h1: `${lang} question paper generator`,
    description: `Make ${lang} medium question papers with AI in about a minute: MCQs, short and long answers with an answer key, written in ${lang} script. Free, no login, any class and subject.`,
    intro: `Built for ${LANG_NOTES[lang]}. Choose the class, subject and chapters, and the AI writes every question, option and answer in ${lang}, keeping formulas, numbers and scientific terms the way ${lang}-medium textbooks write them. Print the paper or save it as a PDF, with a separate answer key.`,
    sample: null,
    native: NATIVE[lang] || null,
    prefill: { className: '', subject: '', language: lang }
  };
});

function related(page) {
  const all = Object.values(PAGES);
  if (page.kind === 'language') return all.filter((p) => p.kind === 'language' && p.slug !== page.slug);
  const sameClass = all.filter((p) => p.kind === 'class' && p.cls === page.cls && p.slug !== page.slug);
  const sameSubject = all.filter((p) => p.kind === 'class' && p.subjKey === page.subjKey && p.slug !== page.slug);
  return [...sameClass, ...sameSubject].slice(0, 10);
}

module.exports = { PAGES, related };
