const router = require('express').Router();
const { z } = require('zod');
const Submission = require('../models/Submission');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const escapeRegex = require('../utils/escapeRegex');
const objectId = require('../utils/objectId');
const validate = require('../middleware/validate');
const auth = require('../middleware/auth');

router.use(auth);

const listSchema = z.object({ tab: z.enum(['all', 'unread', 'archived']).default('all'), q: z.string().trim().max(100).optional() });
const updateSchema = z.object({ unread: z.boolean(), archived: z.boolean() }).partial().refine((v) => Object.keys(v).length > 0, 'Provide at least one field');
const replySchema = z.object({ text: z.string().trim().min(1, 'Write a reply first').max(5000) });

router.get('/', validate(listSchema, 'query'), asyncHandler(async (req, res) => {
  const { tab, q } = req.query;
  const filter = { workspace: req.user.workspace };
  if (tab === 'archived') filter.archived = true;
  else filter.archived = false;
  if (tab === 'unread') filter.unread = true;
  if (q) {
    const rx = { $regex: escapeRegex(q), $options: 'i' };
    filter.$or = [{ sender: rx }, { subject: rx }];
  }
  res.json({ items: await Submission.find(filter).sort({ createdAt: -1 }).limit(100) });
}));

router.patch('/:id', validate(updateSchema), asyncHandler(async (req, res) => {
  const item = await Submission.findOneAndUpdate({ _id: objectId(req.params.id, 'Submission'), workspace: req.user.workspace }, req.body, { new: true });
  if (!item) throw new AppError(404, 'Submission not found');
  res.json({ item });
}));

// Stores the reply on the submission. Email delivery is not configured in this project.
router.post('/:id/reply', validate(replySchema), asyncHandler(async (req, res) => {
  const item = await Submission.findOneAndUpdate(
    { _id: objectId(req.params.id, 'Submission'), workspace: req.user.workspace },
    { $push: { replies: { text: req.body.text, by: req.user.name } }, $set: { unread: false } },
    { new: true }
  );
  if (!item) throw new AppError(404, 'Submission not found');
  res.json({ item });
}));

module.exports = router;
