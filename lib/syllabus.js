// Chapter lists for the free question paper library (lib/library.js).
//
// Classes 9-12 follow the current (rationalised) NCERT books, so chapter
// numbers match what CBSE teachers and students search for ("class 10
// science chapter 1 question paper"). Classes 6-8 use topic names without
// numbers, because NCERT replaced those books in 2024-26 and state boards
// order the topics differently; the topics themselves are taught everywhere.
//
// Social Science chapters come from four separate books (History,
// Geography, Political Science, Economics), so they carry no number either.

const SUBJECTS = {
  maths: { name: 'Maths', long: 'Mathematics' },
  science: { name: 'Science', long: 'Science' },
  'social-science': { name: 'Social Science', long: 'Social Science' },
  physics: { name: 'Physics', long: 'Physics' },
  chemistry: { name: 'Chemistry', long: 'Chemistry' },
  biology: { name: 'Biology', long: 'Biology' }
};

const numbered = (list) => list.map((name, i) => ({ no: i + 1, name }));
const topics = (list) => list.map((name) => ({ no: null, name }));

const CHAPTERS = {
  6: {
    maths: topics(['Knowing Our Numbers', 'Whole Numbers', 'Factors and Multiples', 'Basic Geometrical Ideas', 'Integers', 'Fractions', 'Decimals', 'Data Handling', 'Perimeter and Area', 'Introduction to Algebra', 'Ratio and Proportion', 'Symmetry']),
    science: topics(['Food and Its Sources', 'Components of Food', 'Separation of Substances', 'Sorting Materials into Groups', 'Changes Around Us', 'Living Organisms and Their Surroundings', 'Body Movements', 'Motion and Measurement of Distances', 'Light, Shadows and Reflections', 'Electricity and Circuits', 'Fun with Magnets', 'Water', 'Air Around Us'])
  },
  7: {
    maths: topics(['Integers', 'Fractions and Decimals', 'Data Handling', 'Simple Equations', 'Lines and Angles', 'The Triangle and Its Properties', 'Comparing Quantities', 'Rational Numbers', 'Perimeter and Area', 'Algebraic Expressions', 'Exponents and Powers', 'Symmetry']),
    science: topics(['Nutrition in Plants', 'Nutrition in Animals', 'Heat', 'Acids, Bases and Salts', 'Physical and Chemical Changes', 'Respiration in Organisms', 'Transportation in Animals and Plants', 'Reproduction in Plants', 'Motion and Time', 'Electric Current and Its Effects', 'Light', 'Forests: Our Lifeline', 'Wastewater Story'])
  },
  8: {
    maths: topics(['Rational Numbers', 'Linear Equations in One Variable', 'Understanding Quadrilaterals', 'Data Handling', 'Squares and Square Roots', 'Cubes and Cube Roots', 'Comparing Quantities', 'Algebraic Expressions and Identities', 'Mensuration', 'Exponents and Powers', 'Direct and Inverse Proportions', 'Factorisation', 'Introduction to Graphs']),
    science: topics(['Crop Production and Management', 'Microorganisms: Friend and Foe', 'Coal and Petroleum', 'Combustion and Flame', 'Conservation of Plants and Animals', 'Cell: Structure and Functions', 'Reproduction in Animals', 'Reaching the Age of Adolescence', 'Force and Pressure', 'Friction', 'Sound', 'Chemical Effects of Electric Current', 'Some Natural Phenomena', 'Light', 'Synthetic Fibres and Plastics', 'Materials: Metals and Non-Metals'])
  },
  9: {
    maths: numbered(['Number Systems', 'Polynomials', 'Coordinate Geometry', 'Linear Equations in Two Variables', "Introduction to Euclid's Geometry", 'Lines and Angles', 'Triangles', 'Quadrilaterals', 'Circles', "Heron's Formula", 'Surface Areas and Volumes', 'Statistics']),
    science: numbered(['Matter in Our Surroundings', 'Is Matter Around Us Pure?', 'Atoms and Molecules', 'Structure of the Atom', 'The Fundamental Unit of Life', 'Tissues', 'Motion', 'Force and Laws of Motion', 'Gravitation', 'Work and Energy', 'Sound', 'Improvement in Food Resources']),
    'social-science': topics([
      'The French Revolution', 'Socialism in Europe and the Russian Revolution', 'Nazism and the Rise of Hitler', 'Forest Society and Colonialism', 'Pastoralists in the Modern World',
      'India: Size and Location', 'Physical Features of India', 'Drainage', 'Climate', 'Natural Vegetation and Wildlife', 'Population',
      'What is Democracy? Why Democracy?', 'Constitutional Design', 'Electoral Politics', 'Working of Institutions', 'Democratic Rights',
      'The Story of Village Palampur', 'People as Resource', 'Poverty as a Challenge', 'Food Security in India'
    ])
  },
  10: {
    maths: numbered(['Real Numbers', 'Polynomials', 'Pair of Linear Equations in Two Variables', 'Quadratic Equations', 'Arithmetic Progressions', 'Triangles', 'Coordinate Geometry', 'Introduction to Trigonometry', 'Some Applications of Trigonometry', 'Circles', 'Areas Related to Circles', 'Surface Areas and Volumes', 'Statistics', 'Probability']),
    science: numbered(['Chemical Reactions and Equations', 'Acids, Bases and Salts', 'Metals and Non-metals', 'Carbon and Its Compounds', 'Life Processes', 'Control and Coordination', 'How Do Organisms Reproduce?', 'Heredity', 'Light: Reflection and Refraction', 'The Human Eye and the Colourful World', 'Electricity', 'Magnetic Effects of Electric Current', 'Our Environment']),
    'social-science': topics([
      'The Rise of Nationalism in Europe', 'Nationalism in India', 'The Making of a Global World', 'The Age of Industrialisation', 'Print Culture and the Modern World',
      'Resources and Development', 'Forest and Wildlife Resources', 'Water Resources', 'Agriculture', 'Minerals and Energy Resources', 'Manufacturing Industries', 'Lifelines of National Economy',
      'Power Sharing', 'Federalism', 'Gender, Religion and Caste', 'Political Parties', 'Outcomes of Democracy',
      'Development', 'Sectors of the Indian Economy', 'Money and Credit', 'Globalisation and the Indian Economy', 'Consumer Rights'
    ])
  },
  11: {
    maths: numbered(['Sets', 'Relations and Functions', 'Trigonometric Functions', 'Complex Numbers and Quadratic Equations', 'Linear Inequalities', 'Permutations and Combinations', 'Binomial Theorem', 'Sequences and Series', 'Straight Lines', 'Conic Sections', 'Introduction to Three Dimensional Geometry', 'Limits and Derivatives', 'Statistics', 'Probability']),
    physics: numbered(['Units and Measurements', 'Motion in a Straight Line', 'Motion in a Plane', 'Laws of Motion', 'Work, Energy and Power', 'System of Particles and Rotational Motion', 'Gravitation', 'Mechanical Properties of Solids', 'Mechanical Properties of Fluids', 'Thermal Properties of Matter', 'Thermodynamics', 'Kinetic Theory', 'Oscillations', 'Waves']),
    chemistry: numbered(['Some Basic Concepts of Chemistry', 'Structure of Atom', 'Classification of Elements and Periodicity in Properties', 'Chemical Bonding and Molecular Structure', 'Thermodynamics', 'Equilibrium', 'Redox Reactions', 'Organic Chemistry: Some Basic Principles and Techniques', 'Hydrocarbons']),
    biology: numbered(['The Living World', 'Biological Classification', 'Plant Kingdom', 'Animal Kingdom', 'Morphology of Flowering Plants', 'Anatomy of Flowering Plants', 'Structural Organisation in Animals', 'Cell: The Unit of Life', 'Biomolecules', 'Cell Cycle and Cell Division', 'Photosynthesis in Higher Plants', 'Respiration in Plants', 'Plant Growth and Development', 'Breathing and Exchange of Gases', 'Body Fluids and Circulation', 'Excretory Products and Their Elimination', 'Locomotion and Movement', 'Neural Control and Coordination', 'Chemical Coordination and Integration'])
  },
  12: {
    maths: numbered(['Relations and Functions', 'Inverse Trigonometric Functions', 'Matrices', 'Determinants', 'Continuity and Differentiability', 'Application of Derivatives', 'Integrals', 'Application of Integrals', 'Differential Equations', 'Vector Algebra', 'Three Dimensional Geometry', 'Linear Programming', 'Probability']),
    physics: numbered(['Electric Charges and Fields', 'Electrostatic Potential and Capacitance', 'Current Electricity', 'Moving Charges and Magnetism', 'Magnetism and Matter', 'Electromagnetic Induction', 'Alternating Current', 'Electromagnetic Waves', 'Ray Optics and Optical Instruments', 'Wave Optics', 'Dual Nature of Radiation and Matter', 'Atoms', 'Nuclei', 'Semiconductor Electronics']),
    chemistry: numbered(['Solutions', 'Electrochemistry', 'Chemical Kinetics', 'The d- and f-Block Elements', 'Coordination Compounds', 'Haloalkanes and Haloarenes', 'Alcohols, Phenols and Ethers', 'Aldehydes, Ketones and Carboxylic Acids', 'Amines', 'Biomolecules']),
    biology: numbered(['Sexual Reproduction in Flowering Plants', 'Human Reproduction', 'Reproductive Health', 'Principles of Inheritance and Variation', 'Molecular Basis of Inheritance', 'Evolution', 'Human Health and Disease', 'Microbes in Human Welfare', 'Biotechnology: Principles and Processes', 'Biotechnology and Its Applications', 'Organisms and Populations', 'Ecosystem', 'Biodiversity and Conservation'])
  }
};

const slugify = (s) =>
  String(s)
    .toLowerCase()
    .replace(/['’?:]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const CLASSES = Object.keys(CHAPTERS).map(Number);

// Mediums the library is offered in, besides English. Each has a Unicode
// range so generated papers can be checked to really be in that script.
const MEDIUMS = {
  Hindi: /[ऀ-ॿ]/g,
  Marathi: /[ऀ-ॿ]/g,
  Tamil: /[஀-௿]/g,
  Telugu: /[ఀ-౿]/g,
  Kannada: /[ಀ-೿]/g,
  Malayalam: /[ഀ-ൿ]/g,
  Bengali: /[ঀ-৿]/g,
  Assamese: /[ঀ-৿]/g,
  Gujarati: /[઀-૿]/g,
  Odia: /[଀-୿]/g,
  Punjabi: /[਀-੿]/g,
  Urdu: /[؀-ۿ]/g
};

function subjectsFor(cls) {
  return Object.keys(CHAPTERS[cls] || {});
}

function chaptersFor(cls, subject) {
  return ((CHAPTERS[cls] || {})[subject] || []).map((c) => ({ ...c, slug: slugify(c.name) }));
}

function findChapter(cls, subject, slug) {
  return chaptersFor(cls, subject).find((c) => c.slug === slug) || null;
}

// "Chapter 1: Chemical Reactions and Equations" or just the topic name.
const chapterLabel = (c) => (c.no ? `Chapter ${c.no}: ${c.name}` : c.name);

function allChapters() {
  const out = [];
  CLASSES.forEach((cls) => subjectsFor(cls).forEach((subject) => chaptersFor(cls, subject).forEach((c) => out.push({ cls, subject, ...c }))));
  return out;
}

module.exports = { SUBJECTS, CHAPTERS, CLASSES, MEDIUMS, slugify, subjectsFor, chaptersFor, findChapter, chapterLabel, allChapters };
