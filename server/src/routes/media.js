const router = require('express').Router();
const { z } = require('zod');
const Media = require('../models/Media');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const escapeRegex = require('../utils/escapeRegex');
const objectId = require('../utils/objectId');
const validate = require('../middleware/validate');
const auth = require('../middleware/auth');

router.use(auth);

const format = z.enum(['WEBP', 'SVG', 'PDF']);
const createSchema = z.object({
  name: z.string().trim().min(1, 'File name is required').max(160),
  format,
  dims: z.string().trim().max(40).optional(),
  size: z.string().trim().max(20).optional(),
  alt: z.string().trim().max(300).optional(),
});
const updateSchema = z.object({ name: z.string().trim().min(1).max(160), alt: z.string().trim().max(300) }).partial().refine((v) => Object.keys(v).length > 0, 'Provide at least one field');
const listSchema = z.object({ q: z.string().trim().max(100).optional(), format: format.optional() });

router.get('/', validate(listSchema, 'query'), asyncHandler(async (req, res) => {
  const filter = { workspace: req.user.workspace };
  if (req.query.format) filter.format = req.query.format;
  if (req.query.q) {
    const rx = { $regex: escapeRegex(req.query.q), $options: 'i' };
    filter.$or = [{ name: rx }, { alt: rx }];
  }
  res.json({ items: await Media.find(filter).sort({ createdAt: -1 }).limit(200) });
}));

router.post('/', validate(createSchema), asyncHandler(async (req, res) => {
  const item = await Media.create({ ...req.body, workspace: req.user.workspace });
  res.status(201).json({ item });
}));

router.patch('/:id', validate(updateSchema), asyncHandler(async (req, res) => {
  const item = await Media.findOneAndUpdate({ _id: objectId(req.params.id, 'Asset'), workspace: req.user.workspace }, req.body, { new: true, runValidators: true });
  if (!item) throw new AppError(404, 'Asset not found');
  res.json({ item });
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  const item = await Media.findOneAndDelete({ _id: objectId(req.params.id, 'Asset'), workspace: req.user.workspace });
  if (!item) throw new AppError(404, 'Asset not found');
  res.status(204).end();
}));

module.exports = router;
