const Locale = require('../models/Locale');
const Page = require('../models/Page');

// Coverage = pages in this locale compared with pages in the primary locale.
// It is an approximation: pages are not linked as translations of each other.
async function localeCoverage(workspace) {
  const [locales, counts] = await Promise.all([
    Locale.find({ workspace }).sort({ primary: -1, code: 1 }),
    Page.aggregate([{ $match: { workspace } }, { $group: { _id: '$locale', n: { $sum: 1 } } }]),
  ]);
  const byCode = Object.fromEntries(counts.map((c) => [c._id, c.n]));
  const primary = locales.find((l) => l.primary);
  const primaryCount = primary ? byCode[primary.code] || 0 : 0;

  return locales.map((l) => {
    const pageCount = byCode[l.code] || 0;
    const coverage = l.primary ? 100 : primaryCount === 0 ? 0 : Math.min(100, Math.round((pageCount / primaryCount) * 100));
    const missing = l.primary ? 0 : Math.max(0, primaryCount - pageCount);
    return { ...l.toJSON(), coverage, pageCount, missing };
  });
}

module.exports = { localeCoverage };
