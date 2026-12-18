const router = require('express').Router();
const { z } = require('zod');
const Locale = require('../models/Locale');
const Page = require('../models/Page');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const objectId = require('../utils/objectId');
const validate = require('../middleware/validate');
const auth = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const { localeCoverage } = require('../services/locales');

router.use(auth);

const createSchema = z.object({
  code: z.string().trim().regex(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/, 'Use a BCP-47 code such as es-ES'),
  name: z.string().trim().min(1, 'Language name is required').max(80),
  fallback: z.string().trim().max(20).optional(),
});
const updateSchema = z.object({ active: z.boolean() });

router.get('/', asyncHandler(async (req, res) => {
  res.json({ items: await localeCoverage(req.user.workspace) });
}));

router.post('/', requireRole('Admin'), validate(createSchema), asyncHandler(async (req, res) => {
  const { code, name, fallback } = req.body;
  if (fallback && !(await Locale.exists({ workspace: req.user.workspace, code: fallback }))) throw new AppError(400, 'Fallback locale does not exist');
  try {
    const item = await Locale.create({ workspace: req.user.workspace, code, name, fallback: fallback || '', active: false });
    res.status(201).json({ item });
  } catch (err) {
    if (err.code === 11000) throw new AppError(409, `Locale ${code} already exists`);
    throw err;
  }
}));

router.patch('/:id', requireRole('Admin'), validate(updateSchema), asyncHandler(async (req, res) => {
  const locale = await Locale.findOne({ _id: objectId(req.params.id, 'Locale'), workspace: req.user.workspace });
  if (!locale) throw new AppError(404, 'Locale not found');
  if (locale.primary) throw new AppError(400, 'The primary locale cannot be disabled');
  locale.active = req.body.active;
  await locale.save();
  res.json({ item: locale });
}));

router.delete('/:id', requireRole('Admin'), asyncHandler(async (req, res) => {
  const locale = await Locale.findOne({ _id: objectId(req.params.id, 'Locale'), workspace: req.user.workspace });
  if (!locale) throw new AppError(404, 'Locale not found');
  if (locale.primary) throw new AppError(400, 'The primary locale cannot be removed');
  if (await Page.exists({ workspace: req.user.workspace, locale: locale.code })) throw new AppError(409, 'Move or delete the pages in this locale first');
  await locale.deleteOne();
  res.status(204).end();
}));

module.exports = router;
