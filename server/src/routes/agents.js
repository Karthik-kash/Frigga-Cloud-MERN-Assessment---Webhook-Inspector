const router = require('express').Router();
const { z } = require('zod');
const Agent = require('../models/Agent');
const AgentRun = require('../models/AgentRun');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const objectId = require('../utils/objectId');
const validate = require('../middleware/validate');
const auth = require('../middleware/auth');
const { runAgent } = require('../services/agentRunner');

router.use(auth);

const findAgent = async (req) => {
  const agent = await Agent.findOne({ _id: objectId(req.params.id, 'Agent'), workspace: req.user.workspace });
  if (!agent) throw new AppError(404, 'Agent not found');
  return agent;
};

router.get('/', asyncHandler(async (req, res) => {
  const [agents, runs] = await Promise.all([
    Agent.find({ workspace: req.user.workspace }).sort({ createdAt: 1 }),
    AgentRun.find({ workspace: req.user.workspace }).sort({ createdAt: -1 }).limit(20),
  ]);
  res.json({ agents, runs });
}));

router.patch('/:id', validate(z.object({ active: z.boolean() })), asyncHandler(async (req, res) => {
  const agent = await findAgent(req);
  agent.active = req.body.active;
  await agent.save();
  res.json({ agent });
}));

router.post('/:id/run', asyncHandler(async (req, res) => {
  const run = await runAgent(await findAgent(req));
  res.status(201).json({ run });
}));

module.exports = router;
