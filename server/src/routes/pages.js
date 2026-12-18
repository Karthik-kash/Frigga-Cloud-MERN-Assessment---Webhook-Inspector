const router = require('express').Router();
const { z } = require('zod');
const Page = require('../models/Page');
const Locale = require('../models/Locale');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const escapeRegex = require('../utils/escapeRegex');
const objectId = require('../utils/objectId');
const validate = require('../middleware/validate');
const auth = require('../middleware/auth');

router.use(auth);

const RESERVED = /^\/(api|studio)(\/|$)/i;
const slug = z.string().trim().min(1).max(200)
  .regex(/^\/[A-Za-z0-9\-_/.]*$/, 'URL slug must start with / and use letters, numbers, - _ . or /')
  .refine((s) => !s.includes('//'), 'URL slug cannot contain //')
  .refine((s) => !RESERVED.test(s), 'URL slug cannot use a reserved path (/api, /studio)');

const fields = {
  title: z.string().trim().min(1, 'Title is required').max(160),
  locale: z.string().trim().min(2).max(20),
  slug,
  tag: z.string().trim().max(30),
  summary: z.string().max(500),
  body: z.string().max(50000),
  status: z.enum(['Draft', 'Published']),
  seoTitle: z.string().trim().max(120),
  seoDescription: z.string().trim().max(320),
  robots: z.enum(['index, follow', 'noindex, follow', 'noindex, nofollow']),
};
const createSchema = z.object({ title: fields.title, locale: fields.locale, slug: fields.slug, tag: fields.tag.optional(), summary: fields.summary.optional(), body: fields.body.optional(), status: fields.status.optional() });
const updateSchema = z.object(fields).partial().refine((v) => Object.keys(v).length > 0, 'Provide at least one field');
const listSchema = z.object({
  q: z.string().trim().max(100).optional(),
  status: z.enum(['Draft', 'Published']).optional(),
  locale: z.string().max(20).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

async function assertLocale(workspace, code) {
  if (!(await Locale.exists({ workspace, code }))) throw new AppError(400, `Locale ${code} is not configured. Add it under Languages first.`);
}

const duplicate = (err) => {
  if (err.code === 11000) throw new AppError(409, 'That URL slug already exists for this locale');
  throw err;
};

router.get('/', validate(listSchema, 'query'), asyncHandler(async (req, res) => {
  const { q, status, locale, limit } = req.query;
  const filter = { workspace: req.user.workspace };
  if (status) filter.status = status;
  if (locale) filter.locale = locale;
  if (q) {
    const rx = { $regex: escapeRegex(q), $options: 'i' };
    filter.$or = [{ title: rx }, { slug: rx }];
  }
  const [items, total] = await Promise.all([Page.find(filter).select('-body').sort({ updatedAt: -1 }).limit(limit), Page.countDocuments(filter)]);
  res.json({ items, total });
}));

router.get('/:id', asyncHandler(async (req, res) => {
  const page = await Page.findOne({ _id: objectId(req.params.id, 'Page'), workspace: req.user.workspace });
  if (!page) throw new AppError(404, 'Page not found');
  res.json({ page });
}));

router.post('/', validate(createSchema), asyncHandler(async (req, res) => {
  await assertLocale(req.user.workspace, req.body.locale);
  const data = { ...req.body, workspace: req.user.workspace };
  if (data.status === 'Published') data.publishedAt = new Date();
  const page = await Page.create(data).catch(duplicate);
  res.status(201).json({ page });
}));

router.patch('/:id', validate(updateSchema), asyncHandler(async (req, res) => {
  const page = await Page.findOne({ _id: objectId(req.params.id, 'Page'), workspace: req.user.workspace });
  if (!page) throw new AppError(404, 'Page not found');
  if (req.body.locale && req.body.locale !== page.locale) await assertLocale(req.user.workspace, req.body.locale);
  if (req.body.status === 'Published' && page.status !== 'Published') page.publishedAt = new Date();
  page.set(req.body);
  await page.save().catch(duplicate);
  res.json({ page });
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  const page = await Page.findOneAndDelete({ _id: objectId(req.params.id, 'Page'), workspace: req.user.workspace });
  if (!page) throw new AppError(404, 'Page not found');
  res.status(204).end();
}));

module.exports = router;
