// Starter lists for a group's company finder: well-known Indian employers
// per domain (name, sector, head-office city, website). They're a starting
// point only — imported as "Researching" with a note to check current
// fresher hiring before contacting. Staff add roles and hiring months.
const NOTE = 'Starter list — check current fresher hiring before contacting.';

const STARTER = {
  fintech: [
    ['Razorpay', 'Payments', 'Bengaluru', 'razorpay.com'],
    ['PhonePe', 'Payments', 'Bengaluru', 'phonepe.com'],
    ['Paytm', 'Payments', 'Noida', 'paytm.com'],
    ['Pine Labs', 'Payments', 'Noida', 'pinelabs.com'],
    ['PayU India', 'Payments', 'Gurugram', 'payu.in'],
    ['Juspay', 'Payments', 'Bengaluru', 'juspay.in'],
    ['BharatPe', 'Payments', 'New Delhi', 'bharatpe.com'],
    ['MobiKwik', 'Payments', 'Gurugram', 'mobikwik.com'],
    ['CRED', 'Payments', 'Bengaluru', 'cred.club'],
    ['M2P Fintech', 'Payments infrastructure', 'Chennai', 'm2pfintech.com'],
    ['Zerodha', 'Broking', 'Bengaluru', 'zerodha.com'],
    ['Groww', 'Investments', 'Bengaluru', 'groww.in'],
    ['Upstox', 'Broking', 'Mumbai', 'upstox.com'],
    ['Angel One', 'Broking', 'Mumbai', 'angelone.in'],
    ['Navi', 'Lending & insurance', 'Bengaluru', 'navi.com'],
    ['Lendingkart', 'Lending', 'Ahmedabad', 'lendingkart.com'],
    ['KreditBee', 'Lending', 'Bengaluru', 'kreditbee.in'],
    ['Perfios', 'Financial data', 'Bengaluru', 'perfios.com'],
    ['Signzy', 'KYC / RegTech', 'Bengaluru', 'signzy.com'],
    ['IDfy', 'KYC / verification', 'Mumbai', 'idfy.com'],
    ['Policybazaar', 'Insurtech', 'Gurugram', 'policybazaar.com'],
    ['Acko', 'Insurtech', 'Bengaluru', 'acko.com'],
    ['Go Digit Insurance', 'Insurtech', 'Bengaluru', 'godigit.com'],
    ['HDFC Bank', 'Bank', 'Mumbai', 'hdfcbank.com'],
    ['ICICI Bank', 'Bank', 'Mumbai', 'icicibank.com'],
    ['Axis Bank', 'Bank', 'Mumbai', 'axisbank.com'],
    ['Kotak Mahindra Bank', 'Bank', 'Mumbai', 'kotak.com'],
    ['Deloitte India', 'Risk & advisory', 'Multiple cities', 'deloitte.com/in'],
    ['EY India', 'Risk & advisory', 'Multiple cities', 'ey.com/en_in'],
    ['KPMG India', 'Risk & advisory', 'Multiple cities', 'kpmg.com/in'],
    ['PwC India', 'Risk & advisory', 'Multiple cities', 'pwc.in']
  ],
  analytics: [
    ['Fractal Analytics', 'Analytics & AI', 'Mumbai', 'fractal.ai'],
    ['Mu Sigma', 'Analytics', 'Bengaluru', 'mu-sigma.com'],
    ['Tiger Analytics', 'Analytics & AI', 'Chennai', 'tigeranalytics.com'],
    ['LatentView Analytics', 'Analytics', 'Chennai', 'latentview.com'],
    ['Tredence', 'Analytics & AI', 'Bengaluru', 'tredence.com'],
    ['Course5 Intelligence', 'Analytics & AI', 'Bengaluru', 'course5i.com'],
    ['Sigmoid', 'Data engineering', 'Bengaluru', 'sigmoid.com'],
    ['Quantiphi', 'AI & data', 'Mumbai', 'quantiphi.com'],
    ['Affine', 'Analytics', 'Bengaluru', 'affine.ai'],
    ['Gramener', 'Data science', 'Hyderabad', 'gramener.com'],
    ['MathCo', 'Analytics', 'Bengaluru', 'mathco.com'],
    ['ZS', 'Analytics & consulting', 'Pune', 'zs.com'],
    ['EXL', 'Analytics & operations', 'Noida', 'exlservice.com'],
    ['WNS', 'Analytics & operations', 'Mumbai', 'wns.com'],
    ['Genpact', 'Analytics & operations', 'Gurugram', 'genpact.com'],
    ['Accenture India', 'IT & analytics', 'Multiple cities', 'accenture.com/in-en'],
    ['TCS', 'IT & analytics', 'Mumbai', 'tcs.com'],
    ['Infosys', 'IT & analytics', 'Bengaluru', 'infosys.com'],
    ['Wipro', 'IT & analytics', 'Bengaluru', 'wipro.com']
  ],
  market: [
    ['NielsenIQ', 'Market research', 'Mumbai', 'nielseniq.com'],
    ['Kantar', 'Market research', 'Mumbai', 'kantar.com'],
    ['Ipsos India', 'Market research', 'Mumbai', 'ipsos.com/en-in'],
    ['Hansa Research', 'Market research', 'Mumbai', 'hansaresearch.com'],
    ['Market Xcel', 'Market research', 'New Delhi', 'market-xcel.com']
  ]
};

const starterFor = (domainKey) => (STARTER[domainKey] || []).map(([name, sector, city, website]) => ({ name, sector, city, website, notes: NOTE }));

module.exports = { starterFor };
