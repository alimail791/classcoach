// CampusOne domains: the skills each domain's entry-level jobs ask for, and
// generic role templates a placement officer can add in one click before
// they have real job descriptions.
//
// skill.keywords: lower-case words or phrases that, found in a job
//   description or a resume, mean the skill is mentioned (lib/campus/match.js).
// skill.practice: how a student closes the gap — shown in their gap plan.
// Role templates are generic profiles of common fresher roles, not any
// company's actual job description.

const COMMON = {
  excel: { name: 'Excel', keywords: ['excel', 'spreadsheet', 'vlookup', 'pivot'], practice: 'Practise VLOOKUP/XLOOKUP, pivot tables and charts on a sample dataset; finish one ClassCoach Excel test.' },
  sql: { name: 'SQL', keywords: ['sql', 'mysql', 'postgres', 'database query', 'queries'], practice: 'Learn SELECT, JOINs and GROUP BY; solve 30 practice queries, then take a timed SQL test.' },
  python: { name: 'Python for data', keywords: ['python', 'pandas', 'numpy', 'jupyter'], practice: 'Do a short pandas course and analyse two public datasets in notebooks.' },
  dashboards: { name: 'Dashboards & BI', keywords: ['dashboard', 'power bi', 'tableau', 'looker', 'data visualisation', 'data visualization'], practice: 'Build one dashboard in Power BI or Excel from a public dataset and add it to your portfolio.' },
  statistics: { name: 'Statistics', keywords: ['statistics', 'statistical', 'regression', 'hypothesis', 'probability'], practice: 'Revise mean/median, distributions, correlation and regression; take a ClassCoach statistics test.' },
  communication: { name: 'Communication', keywords: ['communication', 'presentation', 'written and verbal', 'stakeholder'], practice: 'Present one project in 3 minutes to your class; write a one-page summary of it.' },
  aptitude: { name: 'Aptitude & reasoning', keywords: ['aptitude', 'analytical', 'problem solving', 'problem-solving', 'logical'], practice: 'Take two timed aptitude tests a week (quant, logical, verbal).' },
  reporting: { name: 'Reporting', keywords: ['reporting', 'reports', 'mis', 'documentation'], practice: 'Write a weekly one-page report on a dataset with 3 findings and 1 recommendation.' }
};

const DOMAINS = {
  fintech: {
    key: 'fintech',
    name: 'FinTech',
    skills: {
      ...COMMON,
      accounting: { name: 'Accounting basics', keywords: ['accounting', 'tally', 'gst', 'reconciliation', 'ledger'], practice: 'Revise journal entries, reconciliation and GST basics; take a ClassCoach accounting test.' },
      banking: { name: 'Banking & payments basics', keywords: ['banking', 'payments', 'upi', 'neft', 'imps', 'card', 'nbfc'], practice: 'Learn how UPI, cards, NEFT/IMPS and settlements work; write a one-page explainer.' },
      kyc: { name: 'KYC & AML', keywords: ['kyc', 'aml', 'anti-money laundering', 'due diligence', 'compliance'], practice: 'Study RBI KYC Master Direction and AML red flags; solve 10 case questions.' },
      risk: { name: 'Risk & fraud analytics', keywords: ['risk', 'fraud', 'chargeback', 'transaction monitoring', 'anomaly'], practice: 'Do a mini-project flagging suspicious transactions in a sample dataset.' },
      credit: { name: 'Credit assessment', keywords: ['credit', 'underwriting', 'loan', 'cibil', 'credit score'], practice: 'Learn the 5 Cs of credit and read 3 sample credit appraisal notes; score 5 sample applications.' },
      modelling: { name: 'Financial modelling', keywords: ['financial model', 'financial modelling', 'financial modeling', 'valuation', 'dcf', 'ratio analysis'], practice: 'Build a 3-statement model and a simple DCF for one listed company.' },
      markets: { name: 'Markets & investments', keywords: ['equity', 'mutual fund', 'stock market', 'securities', 'derivatives', 'nism'], practice: 'Prepare for an NISM foundation module; track 5 stocks with a weekly note.' }
    },
    roles: [
      { role: 'Payments Risk Analyst', skills: ['excel', 'sql', 'risk', 'banking', 'dashboards', 'reporting', 'statistics', 'communication'] },
      { role: 'KYC & Compliance Analyst', skills: ['kyc', 'banking', 'excel', 'reporting', 'communication', 'aptitude'] },
      { role: 'Credit Operations Associate', skills: ['credit', 'accounting', 'banking', 'excel', 'kyc', 'communication'] },
      { role: 'Equity Research Associate', skills: ['modelling', 'markets', 'accounting', 'excel', 'statistics', 'reporting', 'communication'] },
      { role: 'Fintech Product Analyst', skills: ['sql', 'python', 'dashboards', 'statistics', 'banking', 'communication', 'aptitude'] }
    ]
  },
  analytics: {
    key: 'analytics',
    name: 'AnalyticsTech',
    skills: {
      ...COMMON,
      ml: { name: 'Machine learning basics', keywords: ['machine learning', 'scikit', 'sklearn', 'classification', 'clustering', 'predictive model'], practice: 'Train and explain one classification model on a public dataset.' },
      cleaning: { name: 'Data cleaning', keywords: ['data cleaning', 'data wrangling', 'etl', 'data quality', 'missing values'], practice: 'Clean a messy public dataset and document every step.' },
      storytelling: { name: 'Data storytelling', keywords: ['storytelling', 'insights', 'business problem', 'recommendations'], practice: 'Turn one analysis into a 5-slide story with a clear recommendation.' },
      cloud: { name: 'Cloud data tools', keywords: ['aws', 'azure', 'gcp', 'bigquery', 'snowflake', 'cloud'], practice: 'Load a dataset into a free BigQuery sandbox and run 10 queries.' }
    },
    roles: [
      { role: 'Data Analyst', skills: ['excel', 'sql', 'dashboards', 'statistics', 'cleaning', 'storytelling', 'communication'] },
      { role: 'BI Developer', skills: ['sql', 'dashboards', 'excel', 'cleaning', 'reporting', 'cloud'] },
      { role: 'Junior Data Scientist', skills: ['python', 'statistics', 'ml', 'sql', 'cleaning', 'storytelling'] },
      { role: 'Business Analyst', skills: ['excel', 'sql', 'statistics', 'storytelling', 'communication', 'aptitude', 'reporting'] }
    ]
  },
  market: {
    key: 'market',
    name: 'Market Analysis',
    skills: {
      ...COMMON,
      research: { name: 'Market research methods', keywords: ['market research', 'survey', 'questionnaire', 'focus group', 'primary research', 'secondary research'], practice: 'Design and run a 15-question survey with 50 responses; summarise the findings.' },
      consumer: { name: 'Consumer insights', keywords: ['consumer', 'customer insights', 'segmentation', 'persona', 'brand'], practice: 'Write 3 customer personas for a local brand from interviews.' },
      spss: { name: 'SPSS / survey analysis', keywords: ['spss', 'cross-tab', 'crosstab', 'survey analysis'], practice: 'Analyse a survey dataset with cross-tabs in SPSS or Excel.' },
      digital: { name: 'Digital marketing analytics', keywords: ['google analytics', 'seo', 'campaign', 'digital marketing', 'social media'], practice: 'Get the free Google Analytics certificate and audit one website.' }
    },
    roles: [
      { role: 'Market Research Analyst', skills: ['research', 'spss', 'excel', 'statistics', 'reporting', 'communication'] },
      { role: 'Consumer Insights Associate', skills: ['consumer', 'research', 'excel', 'communication', 'reporting'] },
      { role: 'Digital Marketing Analyst', skills: ['digital', 'excel', 'dashboards', 'reporting', 'communication'] }
    ]
  },
  agritech: {
    key: 'agritech',
    name: 'AgriTech',
    skills: {
      ...COMMON,
      agronomy: { name: 'Agronomy basics', keywords: ['agronomy', 'crop', 'soil', 'irrigation', 'farm'], practice: 'Revise crop cycles, soil health and irrigation for your region’s 5 main crops.' },
      supply: { name: 'Agri supply chain', keywords: ['supply chain', 'procurement', 'warehouse', 'logistics', 'mandi'], practice: 'Map one crop’s path from farm to retail and list where value is lost.' },
      gis: { name: 'GIS & remote sensing', keywords: ['gis', 'remote sensing', 'satellite', 'qgis', 'ndvi'], practice: 'Make an NDVI map of a district in QGIS from free satellite data.' },
      fieldsales: { name: 'Field sales & farmer outreach', keywords: ['field sales', 'farmer', 'outreach', 'rural', 'agri input'], practice: 'Shadow an agri-input dealer for a day; write a farmer-needs report.' }
    },
    roles: [
      { role: 'Farm Data Analyst', skills: ['agronomy', 'excel', 'dashboards', 'gis', 'reporting'] },
      { role: 'Agri Supply Chain Associate', skills: ['supply', 'excel', 'reporting', 'communication', 'aptitude'] },
      { role: 'Agri Business Development Executive', skills: ['fieldsales', 'agronomy', 'communication', 'excel'] }
    ]
  },
  spacetech: {
    key: 'spacetech',
    name: 'SpaceTech',
    skills: {
      ...COMMON,
      gis: { name: 'GIS & remote sensing', keywords: ['gis', 'remote sensing', 'satellite imagery', 'qgis', 'arcgis'], practice: 'Process one free satellite scene in QGIS and write up what it shows.' },
      embedded: { name: 'Embedded systems', keywords: ['embedded', 'microcontroller', 'arduino', 'firmware', 'c programming'], practice: 'Build and document one microcontroller sensor project.' },
      testing: { name: 'Test & quality engineering', keywords: ['testing', 'quality', 'validation', 'test procedure', 'qa'], practice: 'Write a test procedure for one hardware or software project.' },
      matlab: { name: 'MATLAB / simulation', keywords: ['matlab', 'simulink', 'simulation'], practice: 'Complete MATLAB Onramp and simulate one control system.' }
    },
    roles: [
      { role: 'GIS / Remote Sensing Analyst', skills: ['gis', 'python', 'statistics', 'reporting'] },
      { role: 'Embedded Test Engineer (trainee)', skills: ['embedded', 'testing', 'matlab', 'reporting'] }
    ]
  },
  healthtech: {
    key: 'healthtech',
    name: 'HealthTech',
    skills: {
      ...COMMON,
      clinical: { name: 'Clinical data basics', keywords: ['clinical', 'patient data', 'ehr', 'emr', 'clinical trial'], practice: 'Learn what an EHR holds and how clinical trial data is recorded; take a short GCP course.' },
      coding: { name: 'Medical coding', keywords: ['medical coding', 'icd-10', 'icd', 'cpt'], practice: 'Practise ICD-10 coding on 50 sample cases.' },
      terminology: { name: 'Medical terminology', keywords: ['medical terminology', 'anatomy', 'physiology'], practice: 'Revise anatomy and common terms; take a ClassCoach terminology test.' },
      privacy: { name: 'Health data privacy', keywords: ['hipaa', 'data privacy', 'confidentiality', 'dpdp'], practice: 'Read a summary of India’s DPDP Act and HIPAA basics; list 5 do’s and don’ts.' }
    },
    roles: [
      { role: 'Clinical Data Associate', skills: ['clinical', 'excel', 'terminology', 'privacy', 'reporting'] },
      { role: 'Medical Coder (trainee)', skills: ['coding', 'terminology', 'privacy', 'excel'] },
      { role: 'Health Informatics Analyst', skills: ['clinical', 'sql', 'excel', 'dashboards', 'privacy'] }
    ]
  }
};

// Skill levels a student rates themselves on (verified by tests later).
const LEVELS = [
  { v: 0, label: 'Not started' },
  { v: 1, label: 'Heard of it' },
  { v: 2, label: 'Basic' },
  { v: 3, label: 'Job-ready' },
  { v: 4, label: 'Strong' }
];
const JOB_READY_LEVEL = 3;

const getDomain = (key) => DOMAINS[key] || DOMAINS.fintech;
const domainList = () => Object.values(DOMAINS).map((d) => ({ key: d.key, name: d.name }));

module.exports = { DOMAINS, LEVELS, JOB_READY_LEVEL, getDomain, domainList };
