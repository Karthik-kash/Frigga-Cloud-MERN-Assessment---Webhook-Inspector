const crypto = require('crypto');
const router = require('express').Router();
const { z } = require('zod');
const Workspace = require('../models/Workspace');
const Submission = require('../models/Submission');
const Redirect = require('../models/Redirect');
const Page = require('../models/Page');
const ApiKey = require('../models/ApiKey');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const objectId = require('../utils/objectId');
const validate = require('../middleware/validate');
const { publicFormLimiter, publicReadLimiter } = require('../middleware/limiters');

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

const formSchema = z.object({
  form: z.string().trim().max(40).default('CONTACT'),
  sender: z.string().trim().min(1, 'Name is required').max(100),
  email: z.string().trim().email('Enter a valid email address').max(254),
  subject: z.string().trim().min(1, 'Subject is required').max(200),
  body: z.string().trim().min(1, 'Message is required').max(5000),
  locale: z.string().trim().max(20).optional(),
  website: z.string().optional(), // honeypot: real visitors never fill this
});

// Website contact forms post here. The workspace id in the URL is not a secret and grants no read access.
router.post('/forms/:workspaceId', publicFormLimiter, validate(formSchema), asyncHandler(async (req, res) => {
  const id = objectId(req.params.workspaceId, 'Workspace');
  if (req.body.website) return res.status(202).json({ ok: true }); // pretend success to bots
  if (!(await Workspace.exists({ _id: id }))) throw new AppError(404, 'Workspace not found');
  const { website, ...data } = req.body;
  await Submission.create({ ...data, workspace: id });
  res.status(201).json({ ok: true });
}));

// An edge or middleware asks: should this path redirect? Counts a hit when it does.
router.get('/redirect/:workspaceId', publicReadLimiter, validate(z.object({ path: z.string().max(300) }), 'query'), asyncHandler(async (req, res) => {
  const rule = await Redirect.findOneAndUpdate(
    { workspace: objectId(req.params.workspaceId, 'Workspace'), from: req.query.path, active: true },
    { $inc: { hits: 1 } },
    { new: true }
  );
  if (!rule) throw new AppError(404, 'No redirect for that path');
  res.json({ to: rule.to, code: Number(rule.code) });
}));

// Read-only content API, authenticated with an API token from Settings.
router.get('/pages', publicReadLimiter, validate(z.object({ locale: z.string().max(20).optional() }), 'query'), asyncHandler(async (req, res) => {
  const [scheme, token] = (req.get('authorization') || '').split(' ');
  if (scheme !== 'Bearer' || !token) throw new AppError(401, 'API token required');
  const key = await ApiKey.findOneAndUpdate({ hash: sha256(token) }, { lastUsedAt: new Date() });
  if (!key) throw new AppError(401, 'Invalid API token');
  const filter = { workspace: key.workspace, status: 'Published' };
  if (req.query.locale) filter.locale = req.query.locale;
  const pages = await Page.find(filter).select('title slug locale tag summary body publishedAt robots').sort({ publishedAt: -1 }).limit(200);
  res.json({ items: pages });
}));

module.exports = router;
