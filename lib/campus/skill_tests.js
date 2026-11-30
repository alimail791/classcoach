// CampusOne skill checks: a short multiple-choice test per skill that turns a
// student's self-rating into a verified level. 5 questions, picked from the
// skill's bank in random order. Score → level: 5 = Strong (4), 4 = Job-ready
// (3), 3 = Basic (2), 0–2 = Heard of it (1).
//
// Each question: q, options (4), a (index of the correct option).
// Skills without a bank (communication, storytelling, …) stay self-rated —
// those are better judged in a mock interview.

const BANK = {
  excel: [
    { q: 'Which function looks up a value in the first column of a range and returns a value from another column in the same row?', options: ['SUMIF', 'VLOOKUP', 'COUNTA', 'CONCAT'], a: 1 },
    { q: 'What does a pivot table mainly do?', options: ['Draws charts automatically', 'Summarises and groups data by categories', 'Protects a sheet with a password', 'Removes duplicate rows'], a: 1 },
    { q: 'In =SUM($B$2:B10), what does the $ do when the formula is copied down?', options: ['Formats the result as currency', 'Keeps B2 fixed while B10 changes', 'Makes the whole range fixed', 'Nothing — it is ignored'], a: 1 },
    { q: 'Which formula counts the cells in A1:A100 that equal "Paid"?', options: ['=COUNT(A1:A100,"Paid")', '=COUNTIF(A1:A100,"Paid")', '=SUMIF(A1:A100,"Paid")', '=IF(A1:A100="Paid")'], a: 1 },
    { q: 'What does =IFERROR(A2/B2, 0) return when B2 is 0?', options: ['#DIV/0!', 'An empty cell', '0', 'A2'], a: 2 },
    { q: 'Which feature highlights cells automatically when a value crosses a limit?', options: ['Data validation', 'Conditional formatting', 'Freeze panes', 'Goal seek'], a: 1 },
    { q: 'What does XLOOKUP do that VLOOKUP cannot do directly?', options: ['Return values from a column to the left of the lookup column', 'Add numbers', 'Sort a list', 'Create a chart'], a: 0 }
  ],
  sql: [
    { q: 'Which clause filters rows before they are grouped?', options: ['HAVING', 'WHERE', 'ORDER BY', 'GROUP BY'], a: 1 },
    { q: 'Which clause filters groups after GROUP BY?', options: ['WHERE', 'HAVING', 'LIMIT', 'DISTINCT'], a: 1 },
    { q: 'An INNER JOIN between customers and orders returns…', options: ['All customers, with or without orders', 'Only customers that have at least one matching order', 'All orders and all customers', 'Only customers with no orders'], a: 1 },
    { q: 'Which query gives the number of orders per city?', options: ['SELECT city, COUNT(*) FROM orders GROUP BY city', 'SELECT COUNT(city) FROM orders', 'SELECT city FROM orders ORDER BY COUNT(*)', 'SELECT * FROM orders WHERE COUNT(*) > 0'], a: 0 },
    { q: 'A LEFT JOIN from customers to orders shows customers with no orders with…', options: ['They are left out', 'NULL in the order columns', 'An error', 'Zero in every column'], a: 1 },
    { q: 'Which finds rows where amount is between 1,000 and 5,000 inclusive?', options: ['WHERE amount IN (1000, 5000)', 'WHERE amount BETWEEN 1000 AND 5000', 'WHERE amount > 1000 OR amount < 5000', 'WHERE amount LIKE 1000-5000'], a: 1 },
    { q: 'What does SELECT DISTINCT city FROM customers return?', options: ['Every row', 'Each city once', 'The number of cities', 'Cities sorted by count'], a: 1 }
  ],
  python: [
    { q: 'In pandas, which loads a CSV file into a DataFrame?', options: ['pd.load("data.csv")', 'pd.read_csv("data.csv")', 'pd.open("data.csv")', 'pd.DataFrame("data.csv")'], a: 1 },
    { q: 'df.groupby("city")["sales"].sum() gives…', options: ['Total sales for each city', 'The number of cities', 'Sales sorted by city', 'The first sale in each city'], a: 0 },
    { q: 'Which shows the first 5 rows of a DataFrame df?', options: ['df.top()', 'df.head()', 'df.first()', 'df[5]'], a: 1 },
    { q: 'How do you keep only rows where df["amount"] is above 1000?', options: ['df.where(amount > 1000)', 'df[df["amount"] > 1000]', 'df.filter(1000)', 'df["amount"] > 1000'], a: 1 },
    { q: 'What does df.isna().sum() tell you?', options: ['The total of each column', 'How many missing values each column has', 'How many rows there are', 'The data type of each column'], a: 1 },
    { q: 'What is the output of len([3, 5, 7])?', options: ['15', '3', '7', '2'], a: 1 }
  ],
  dashboards: [
    { q: 'Which chart is best to show a monthly trend over a year?', options: ['Pie chart', 'Line chart', 'Scatter plot', 'Table'], a: 1 },
    { q: 'A KPI card on a dashboard should show…', options: ['Every row of the data', 'One key number, ideally with a comparison (e.g. vs last month)', 'A long paragraph', 'All the filters'], a: 1 },
    { q: 'In Power BI, a slicer is used to…', options: ['Cut a chart in half', 'Let viewers filter the report', 'Import data', 'Write formulas'], a: 1 },
    { q: 'Comparing sales across 6 regions at one point in time is clearest as a…', options: ['Bar chart', 'Line chart', '3D pie chart', 'Map with no labels'], a: 0 },
    { q: 'Why should a dashboard avoid many different colours for the same kind of data?', options: ['It loads faster', 'Colour should carry meaning; too many colours confuse the reader', 'Printers cannot print colours', 'It is required by Excel'], a: 1 },
    { q: 'In Power BI, DAX is used to…', options: ['Design page layouts', 'Write calculations such as measures', 'Share reports by email', 'Draw maps'], a: 1 }
  ],
  statistics: [
    { q: 'Data: 2, 3, 3, 8, 14. What is the median?', options: ['3', '6', '8', '2'], a: 0 },
    { q: 'Which measure is least affected by a few very large values?', options: ['Mean', 'Median', 'Range', 'Sum'], a: 1 },
    { q: 'A correlation of −0.9 between two variables means…', options: ['No relationship', 'A strong relationship where one rises as the other falls', 'A weak positive relationship', 'One causes the other'], a: 1 },
    { q: 'If a fair coin is tossed twice, the probability of two heads is…', options: ['1/2', '1/3', '1/4', '1'], a: 2 },
    { q: 'Standard deviation measures…', options: ['The middle value', 'How spread out values are around the mean', 'The most common value', 'The total of the values'], a: 1 },
    { q: 'A sample of 100 customers is used to estimate all customers. The bigger the sample, generally…', options: ['The less reliable the estimate', 'The more reliable the estimate', 'The estimate does not change', 'The mean always rises'], a: 1 }
  ],
  aptitude: [
    { q: 'A price rises from ₹400 to ₹500. What is the percentage increase?', options: ['20%', '25%', '100%', '10%'], a: 1 },
    { q: 'Find the next number: 2, 6, 12, 20, 30, ?', options: ['40', '42', '36', '44'], a: 1 },
    { q: 'If 5 workers finish a job in 12 days, how many days will 6 workers take at the same rate?', options: ['10', '14', '8', '15'], a: 0 },
    { q: 'A train covers 180 km in 3 hours. What is its speed?', options: ['50 km/h', '60 km/h', '90 km/h', '540 km/h'], a: 1 },
    { q: 'All analysts are graduates. Some graduates are engineers. Which must be true?', options: ['All engineers are analysts', 'Some analysts are engineers', 'All analysts are graduates', 'No graduate is an analyst'], a: 2 },
    { q: 'Simple interest on ₹10,000 at 8% per year for 2 years is…', options: ['₹800', '₹1,600', '₹1,664', '₹16,000'], a: 1 }
  ],
  reporting: [
    { q: 'A weekly report for a manager should start with…', options: ['How the data was collected', 'The key finding and what to do about it', 'A list of every table', 'A thank-you note'], a: 1 },
    { q: 'MIS stands for…', options: ['Management Information System', 'Monthly Income Statement', 'Main Index Sheet', 'Market Insight Summary'], a: 0 },
    { q: 'Which is the clearest way to report a change?', options: ['"Sales changed."', '"Sales fell 12% vs last month, mainly in Pune."', '"Sales were 4,40,000."', '"See attached."'], a: 1 },
    { q: 'Before sending a report built from a spreadsheet you should first…', options: ['Change the font', 'Check totals and a few figures against the source', 'Add more colours', 'Remove the date'], a: 1 },
    { q: 'A report for a non-technical reader should…', options: ['Use the most technical terms', 'Use plain words and explain any term it must use', 'Avoid numbers', 'Be as long as possible'], a: 1 }
  ],
  accounting: [
    { q: 'Under double entry, every transaction affects…', options: ['One account', 'At least two accounts, with equal debits and credits', 'Only the cash book', 'Only the bank account'], a: 1 },
    { q: 'Which is an asset?', options: ['Bank loan', 'Trade receivables (debtors)', 'Share capital', 'Outstanding salaries'], a: 1 },
    { q: 'A bank reconciliation statement explains…', options: ['Why profit changed', 'Differences between the cash book balance and the bank statement balance', 'GST payable', 'Depreciation'], a: 1 },
    { q: 'GST collected on sales and paid on purchases: the business usually pays the government…', options: ['GST on sales plus GST on purchases', 'GST on sales minus input tax credit on purchases', 'Only GST on purchases', 'Nothing'], a: 1 },
    { q: 'Depreciation is…', options: ['A cash payment', 'Spreading the cost of a fixed asset over its useful life', 'A tax refund', 'Interest on a loan'], a: 1 },
    { q: 'Which statement shows a company\'s assets and liabilities on a date?', options: ['Profit and loss account', 'Balance sheet', 'Cash flow statement', 'Trial balance'], a: 1 }
  ],
  banking: [
    { q: 'UPI payments in India are run by…', options: ['SEBI', 'NPCI', 'IRDAI', 'NABARD'], a: 1 },
    { q: 'Which transfer settles in real time, one transaction at a time, for large amounts?', options: ['NEFT', 'RTGS', 'Cheque', 'Demand draft'], a: 1 },
    { q: 'A "chargeback" in card payments is…', options: ['A cashback offer', 'A reversal of a card payment raised through the card issuer, often a dispute', 'A bank fee for ATM use', 'A type of loan'], a: 1 },
    { q: 'An NBFC differs from a bank mainly because it…', options: ['Cannot lend money', 'Cannot accept demand deposits like savings accounts', 'Is not regulated by RBI', 'Only works abroad'], a: 1 },
    { q: 'MDR in payments means…', options: ['Merchant Discount Rate — the fee a merchant pays per card transaction', 'Minimum Deposit Requirement', 'Monthly Debit Report', 'Maximum Daily Refund'], a: 0 },
    { q: 'IMPS is mainly known for…', options: ['Transfers available 24×7 that settle instantly', 'Only large transfers above ₹2 lakh', 'International transfers', 'Cheque clearing'], a: 0 }
  ],
  kyc: [
    { q: 'KYC stands for…', options: ['Keep Your Cash', 'Know Your Customer', 'Key Yearly Compliance', 'Know Your Credit'], a: 1 },
    { q: 'The main purpose of AML checks is to…', options: ['Increase sales', 'Prevent and detect money laundering and terrorist financing', 'Set interest rates', 'Market products'], a: 1 },
    { q: 'In India, KYC rules for banks and NBFCs are set out mainly by…', options: ['RBI\'s Master Direction on KYC', 'The Companies Act only', 'SEBI\'s mutual fund rules only', 'Each bank freely'], a: 0 },
    { q: 'Which is a common AML red flag?', options: ['Regular salary credits', 'Many cash deposits just below reporting limits', 'A customer updating their address', 'Paying a utility bill online'], a: 1 },
    { q: 'Customer due diligence means…', options: ['Checking a customer\'s identity and assessing their risk', 'Giving a customer a discount', 'Closing old accounts', 'Collecting feedback'], a: 0 },
    { q: 'Re-KYC is usually done more often for…', options: ['Low-risk customers', 'High-risk customers', 'Customers with small balances', 'Customers who use UPI'], a: 1 }
  ],
  risk: [
    { q: 'Transaction monitoring in a payments company is used to…', options: ['Design the app', 'Spot unusual or suspicious transactions', 'Set salaries', 'Print receipts'], a: 1 },
    { q: 'Which pattern most suggests card fraud?', options: ['A small purchase at a usual shop', 'Many quick transactions from new devices in different cities', 'A monthly subscription', 'A refund from a known merchant'], a: 1 },
    { q: 'A "false positive" in fraud detection is…', options: ['A fraud that was missed', 'A genuine transaction wrongly flagged as fraud', 'A correctly caught fraud', 'A system error'], a: 1 },
    { q: 'A velocity rule checks…', options: ['How fast the app loads', 'How many transactions happen in a short time', 'Network speed', 'Interest rate changes'], a: 1 },
    { q: 'Why can blocking too many transactions be a problem?', options: ['It has no cost', 'Genuine customers are annoyed and the business loses revenue', 'It increases fraud', 'It is illegal'], a: 1 },
    { q: 'Chargeback ratio is…', options: ['Chargebacks divided by total transactions', 'Refunds divided by sales', 'Fraud divided by profit', 'Loans divided by deposits'], a: 0 }
  ],
  credit: [
    { q: 'A CIBIL score is used to judge…', options: ['A company\'s share price', 'A borrower\'s credit history and repayment behaviour', 'Inflation', 'A bank\'s profit'], a: 1 },
    { q: 'The "5 Cs of credit" include…', options: ['Character, Capacity, Capital, Collateral, Conditions', 'Cash, Cost, Credit, Card, Cheque', 'Customer, Contract, Cover, Claim, Charge', 'Capital, Coupon, Currency, Cost, Count'], a: 0 },
    { q: 'EMI on a loan includes…', options: ['Only interest', 'Principal and interest', 'Only principal', 'Only processing fee'], a: 1 },
    { q: 'An NPA is a loan where…', options: ['Interest or principal has stayed overdue beyond 90 days', 'The borrower paid early', 'The loan was just given', 'The interest rate is zero'], a: 0 },
    { q: 'A FOIR (fixed obligations to income ratio) of 70% means…', options: ['70% of income already goes to fixed payments — high risk', 'The borrower saves 70%', '70% interest rate', 'The loan is 70% repaid'], a: 0 }
  ],
  modelling: [
    { q: 'A DCF valuation is based on…', options: ['Last year\'s share price', 'Future cash flows discounted to today', 'Number of employees', 'Book value only'], a: 1 },
    { q: 'The three statements linked in a financial model are…', options: ['P&L, balance sheet, cash flow statement', 'Invoice, receipt, voucher', 'Budget, forecast, actuals', 'Ledger, journal, trial balance'], a: 0 },
    { q: 'P/E ratio is…', options: ['Price per share ÷ earnings per share', 'Profit ÷ expenses', 'Price ÷ equity capital', 'Earnings ÷ price'], a: 0 },
    { q: 'A higher discount rate in a DCF gives…', options: ['A higher value', 'A lower value', 'No change', 'A negative value always'], a: 1 },
    { q: 'Current ratio measures…', options: ['Profitability', 'Short-term liquidity (current assets ÷ current liabilities)', 'Debt level', 'Share price growth'], a: 1 }
  ],
  markets: [
    { q: 'The stock market regulator in India is…', options: ['RBI', 'SEBI', 'IRDAI', 'PFRDA'], a: 1 },
    { q: 'A mutual fund\'s NAV is…', options: ['Its total fees', 'The value of one unit', 'The number of investors', 'Its credit rating'], a: 1 },
    { q: 'Nifty 50 is…', options: ['A bank', 'An index of 50 large companies on the NSE', 'A mutual fund', 'A bond'], a: 1 },
    { q: 'An option gives the buyer…', options: ['An obligation to buy', 'A right, not an obligation, to buy or sell at a set price', 'A fixed interest', 'Ownership of the company'], a: 1 },
    { q: 'Diversification mainly aims to…', options: ['Guarantee returns', 'Reduce risk by spreading investments', 'Increase fees', 'Avoid taxes'], a: 1 }
  ],
  ml: [
    { q: 'Predicting whether a customer will churn (yes/no) is a…', options: ['Regression problem', 'Classification problem', 'Clustering problem', 'Sorting problem'], a: 1 },
    { q: 'Why split data into training and test sets?', options: ['To make training faster', 'To check how the model performs on data it has not seen', 'To remove missing values', 'To increase accuracy on training data'], a: 1 },
    { q: 'Overfitting means the model…', options: ['Does well on training data but poorly on new data', 'Does poorly on all data', 'Is too simple', 'Has no parameters'], a: 0 },
    { q: 'Grouping customers by behaviour without labels is…', options: ['Classification', 'Clustering', 'Regression', 'Reinforcement learning'], a: 1 },
    { q: 'With 95% non-fraud transactions, a model that always predicts "non-fraud" has 95% accuracy. This shows…', options: ['The model is excellent', 'Accuracy can mislead on imbalanced data; use precision and recall', 'Fraud is not important', 'The data is wrong'], a: 1 }
  ],
  cleaning: [
    { q: 'The same city written as "Bangalore", "Bengaluru" and "BLR" is a problem of…', options: ['Inconsistent values', 'Missing values', 'Outliers', 'Duplicates'], a: 0 },
    { q: 'A good first step with a new dataset is to…', options: ['Build a model', 'Check its size, columns, types and missing values', 'Delete half the rows', 'Make a dashboard'], a: 1 },
    { q: 'Dropping every row with any missing value can be risky because…', options: ['It is slow', 'You may lose a lot of data and bias the result', 'It is not allowed', 'It changes column names'], a: 1 },
    { q: 'ETL stands for…', options: ['Extract, Transform, Load', 'Edit, Test, Launch', 'Export, Track, Log', 'Enter, Total, List'], a: 0 },
    { q: 'An age value of 250 in customer data is most likely…', options: ['Correct', 'A data entry error / outlier to check', 'A missing value', 'A duplicate'], a: 1 }
  ],
  cloud: [
    { q: 'BigQuery and Snowflake are…', options: ['Cloud data warehouses', 'Spreadsheet apps', 'Programming languages', 'Charting tools'], a: 0 },
    { q: 'In cloud data warehouses you usually pay for…', options: ['Nothing', 'Storage and the data your queries process or the compute they use', 'Only the number of users', 'Only charts'], a: 1 },
    { q: 'AWS S3 is mainly used for…', options: ['Object/file storage', 'Sending email', 'Running Excel', 'Video calls'], a: 0 },
    { q: 'Why select only the columns you need in a cloud query?', options: ['It looks neater', 'It scans less data, so it is faster and cheaper', 'It is required', 'It adds security'], a: 1 }
  ],
  research: [
    { q: 'Primary research means…', options: ['Using published reports', 'Collecting new data yourself, e.g. surveys or interviews', 'Reading news', 'Copying competitor data'], a: 1 },
    { q: 'Which is a leading question to avoid in a survey?', options: ['"How often do you buy tea?"', '"Don\'t you agree our tea is the best?"', '"Which brand did you buy last?"', '"What price did you pay?"'], a: 1 },
    { q: 'A sample is representative when…', options: ['It is very small', 'It reflects the population being studied', 'It is only your friends', 'It is random words'], a: 1 },
    { q: 'A Likert scale question asks people to…', options: ['Write an essay', 'Rate agreement on a scale, e.g. 1–5', 'Choose a brand logo', 'Draw a chart'], a: 1 },
    { q: 'Secondary research uses…', options: ['Data already collected by others', 'Only interviews', 'Only experiments', 'Only focus groups'], a: 0 }
  ],
  spss: [
    { q: 'A cross-tab shows…', options: ['One variable\'s average', 'How two categorical variables relate, in a table', 'A trend line', 'A regression model'], a: 1 },
    { q: 'Which test checks if two categorical variables are related?', options: ['Chi-square test', 'T-test', 'Mean', 'Median'], a: 0 },
    { q: 'A p-value below 0.05 usually means…', options: ['The result is likely not due to chance alone', 'The data is wrong', 'There is no effect', 'The sample is too big'], a: 0 },
    { q: 'Comparing the average spend of two groups uses a…', options: ['T-test', 'Pie chart', 'Cross-tab', 'Word cloud'], a: 0 }
  ],
  digital: [
    { q: 'CTR in digital marketing is…', options: ['Clicks ÷ impressions', 'Cost ÷ revenue', 'Conversions ÷ clicks', 'Total reach'], a: 0 },
    { q: 'SEO aims to…', options: ['Buy ads', 'Rank higher in unpaid search results', 'Send emails', 'Design logos'], a: 1 },
    { q: 'In Google Analytics, a "session" is…', options: ['A group of a user\'s interactions on a site in a time window', 'One page', 'One purchase', 'A newsletter'], a: 0 },
    { q: 'Conversion rate is…', options: ['Visitors who complete a goal ÷ total visitors', 'Clicks ÷ impressions', 'Ad spend ÷ sales', 'Followers ÷ posts'], a: 0 }
  ]
};

const QUESTIONS_PER_TEST = 5;

const hasTest = (skillKey) => !!BANK[skillKey] && BANK[skillKey].length >= QUESTIONS_PER_TEST;

// Random 5 questions; returns their bank indexes (kept server-side with the answers).
function pickQuestions(skillKey) {
  const idx = BANK[skillKey].map((_, i) => i);
  for (let i = idx.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [idx[i], idx[j]] = [idx[j], idx[i]];
  }
  return idx.slice(0, QUESTIONS_PER_TEST);
}

const levelForScore = (correct) => (correct >= 5 ? 4 : correct === 4 ? 3 : correct === 3 ? 2 : 1);

// answers: array of chosen option indexes, same order as `picked`.
function grade(skillKey, picked, answers) {
  const bank = BANK[skillKey];
  let correct = 0;
  picked.forEach((qi, n) => {
    if (bank[qi] && parseInt(answers[n], 10) === bank[qi].a) correct++;
  });
  return { correct, total: picked.length, level: levelForScore(correct) };
}

module.exports = { BANK, QUESTIONS_PER_TEST, hasTest, pickQuestions, grade, levelForScore };
