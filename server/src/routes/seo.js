const router = require('express').Router();
const Agent = require('../models/Agent');
const asyncHandler = require('../utils/asyncHandler');
const auth = require('../middleware/auth');
const { auditPages } = require('../services/seo');
const { runAgent } = require('../services/agentRunner');

router.use(auth);

router.get('/', asyncHandler(async (req, res) => {
  res.json(await auditPages(req.user.workspace));
}));

// Runs a fresh audit and logs it as a run of the SEO agent (if the workspace has one).
router.post('/audit', asyncHandler(async (req, res) => {
  const agent = await Agent.findOne({ workspace: req.user.workspace, kind: 'seo' });
  if (agent) await runAgent(agent);
  res.json(await auditPages(req.user.workspace));
}));

module.exports = router;
