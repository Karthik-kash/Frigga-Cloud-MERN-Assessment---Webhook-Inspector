const router = require('express').Router();
const { z } = require('zod');
const Redirect = require('../models/Redirect');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const escapeRegex = require('../utils/escapeRegex');
const objectId = require('../utils/objectId');
const validate = require('../middleware/validate');
const auth = require('../middleware/auth');

router.use(auth);

const RESERVED = /^\/(api|studio)(\/|$)/i;
// Internal paths only: one leading slash, no whitespace. This also blocks open redirects to other sites.
const internalPath = z.string().trim().min(1).max(300).regex(/^\/(?!\/)\S*$/, 'Use an internal path that starts with a single /');

const createSchema = z.object({ from: internalPath, to: internalPath, code: z.enum(['301', '302', '308']).default('301') });
const updateSchema = z.object({ active: z.boolean() });
const listSchema = z.object({ q: z.string().trim().max(100).optional() });

// Follows the chain of active rules from `to`. If it ever returns to `from`, the new rule would loop.
async function assertNoLoop(workspace, from, to) {
  const rules = await Redirect.find({ workspace, active: true });
  const next = new Map(rules.map((r) => [r.from, r.to]));
  next.set(from, to);
  let cur = to;
  for (let i = 0; i < 25 && next.has(cur); i += 1) {
    cur = next.get(cur);
    if (cur === from) throw new AppError(400, 'This redirect would create a loop');
  }
}

router.get('/', validate(listSchema, 'query'), asyncHandler(async (req, res) => {
  const filter = { workspace: req.user.workspace };
  if (req.query.q) {
    const rx = { $regex: escapeRegex(req.query.q), $options: 'i' };
    filter.$or = [{ from: rx }, { to: rx }];
  }
  res.json({ items: await Redirect.find(filter).sort({ createdAt: -1 }).limit(500) });
}));

router.post('/', validate(createSchema), asyncHandler(async (req, res) => {
  const { from, to, code } = req.body;
  if (RESERVED.test(from) || RESERVED.test(to)) throw new AppError(400, 'Redirects cannot use /api or /studio paths');
  if (from === to) throw new AppError(400, 'Source and destination must be different');
  await assertNoLoop(req.user.workspace, from, to);
  try {
    const item = await Redirect.create({ workspace: req.user.workspace, from, to, code });
    res.status(201).json({ item });
  } catch (err) {
    if (err.code === 11000) throw new AppError(409, 'A redirect from that path already exists');
    throw err;
  }
}));

router.patch('/:id', validate(updateSchema), asyncHandler(async (req, res) => {
  const rule = await Redirect.findOne({ _id: objectId(req.params.id, 'Redirect'), workspace: req.user.workspace });
  if (!rule) throw new AppError(404, 'Redirect not found');
  if (req.body.active) await assertNoLoop(req.user.workspace, rule.from, rule.to);
  rule.active = req.body.active;
  await rule.save();
  res.json({ item: rule });
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  const rule = await Redirect.findOneAndDelete({ _id: objectId(req.params.id, 'Redirect'), workspace: req.user.workspace });
  if (!rule) throw new AppError(404, 'Redirect not found');
  res.status(204).end();
}));

module.exports = router;
