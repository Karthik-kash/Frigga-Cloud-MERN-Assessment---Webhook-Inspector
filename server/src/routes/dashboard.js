const router = require('express').Router();
const Page = require('../models/Page');
const Submission = require('../models/Submission');
const Redirect = require('../models/Redirect');
const AgentRun = require('../models/AgentRun');
const asyncHandler = require('../utils/asyncHandler');
const auth = require('../middleware/auth');
const { auditPages } = require('../services/seo');
const { localeCoverage } = require('../services/locales');

router.use(auth);

router.get('/', asyncHandler(async (req, res) => {
  const ws = req.user.workspace;
  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const [publishedPages, publishedThisWeek, unreadForms, unreadToday, activeRedirects, seo, locales, runs] = await Promise.all([
    Page.countDocuments({ workspace: ws, status: 'Published' }),
    Page.countDocuments({ workspace: ws, status: 'Published', publishedAt: { $gte: weekAgo } }),
    Submission.countDocuments({ workspace: ws, unread: true, archived: false }),
    Submission.countDocuments({ workspace: ws, unread: true, archived: false, createdAt: { $gte: startOfDay } }),
    Redirect.countDocuments({ workspace: ws, active: true }),
    auditPages(ws),
    localeCoverage(ws),
    AgentRun.find({ workspace: ws }).sort({ createdAt: -1 }).limit(3),
  ]);

  const targets = locales.filter((l) => !l.primary && l.active);
  res.json({
    publishedPages,
    publishedThisWeek,
    pendingTranslations: targets.reduce((n, l) => n + l.missing, 0),
    activeTargetLocales: targets.length,
    unreadForms,
    unreadToday,
    activeRedirects,
    seoScore: seo.score,
    locales: locales.filter((l) => l.active),
    runs,
  });
}));

module.exports = router;
