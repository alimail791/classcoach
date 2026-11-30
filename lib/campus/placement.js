// Placements and the pay-after-placement fee model.
//
// A college can pay for CampusOne either by licence (per student per year,
// billed upfront) or pay-after-placement: nothing upfront, and a fee for
// each student placed, by the salary of the offer — like "learn now, pay
// later" training programmes. These slabs are Raise Academy's proposed
// defaults for college freshers; change them here.
const PPA_SLABS = [
  { upTo: 3, fee: 0, label: 'Below ₹3 LPA' },
  { upTo: 5, fee: 5000, label: '₹3–5 LPA' },
  { upTo: 8, fee: 10000, label: '₹5–8 LPA' },
  { upTo: Infinity, fee: 15000, label: '₹8 LPA and above' }
];

const FEE_MODELS = {
  licence: 'Licence (per student per year)',
  ppa: 'Pay after placement (fee per placed student)'
};

function slabFor(ctcLpa) {
  const ctc = Number(ctcLpa) || 0;
  return PPA_SLABS.find((s) => ctc < s.upTo);
}

// Placement summary for a cohort's students (already through studentView or raw rows).
function placementSummary(students) {
  const placed = students.filter((s) => s.placed_at);
  const ctcs = placed.map((s) => Number(s.placed_ctc) || 0).filter((n) => n > 0).sort((a, b) => a - b);
  const median = ctcs.length ? (ctcs.length % 2 ? ctcs[(ctcs.length - 1) / 2] : (ctcs[ctcs.length / 2 - 1] + ctcs[ctcs.length / 2]) / 2) : 0;
  const fees = placed.reduce((n, s) => n + slabFor(s.placed_ctc).fee, 0);
  return { placed: placed.length, highest: ctcs.length ? ctcs[ctcs.length - 1] : 0, median, fees };
}

const lpa = (n) => (n ? `₹${Number(n).toFixed(n % 1 ? 1 : 0)} LPA` : '—');
const rupees = (n) => '₹' + Number(n || 0).toLocaleString('en-IN');

module.exports = { PPA_SLABS, FEE_MODELS, slabFor, placementSummary, lpa, rupees };
