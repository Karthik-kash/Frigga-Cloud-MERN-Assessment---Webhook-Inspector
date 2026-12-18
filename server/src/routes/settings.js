const crypto = require('crypto');
const router = require('express').Router();
const { z } = require('zod');
const Workspace = require('../models/Workspace');
const User = require('../models/User');
const Invite = require('../models/Invite');
const ApiKey = require('../models/ApiKey');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const objectId = require('../utils/objectId');
const validate = require('../middleware/validate');
const auth = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');

router.use(auth);

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
const admin = requireRole('Admin');

const workspaceSchema = z.object({
  name: z.string().trim().min(1, 'Workspace name is required').max(80),
  domain: z.string().trim().max(120).regex(/^[a-z0-9.-]*$/i, 'Use a bare domain such as northwind.press'),
}).partial().refine((v) => Object.keys(v).length > 0, 'Provide at least one field');
const inviteSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address').max(254),
  role: z.enum(['Admin', 'Editor', 'Developer']).default('Editor'),
});
const keySchema = z.object({ name: z.string().trim().min(1, 'Token name is required').max(80) });

// ---- workspace ----
router.get('/workspace', asyncHandler(async (req, res) => {
  const w = await Workspace.findById(req.user.workspace);
  res.json({ workspace: { id: w.id, name: w.name, domain: w.domain } });
}));

router.patch('/workspace', admin, validate(workspaceSchema), asyncHandler(async (req, res) => {
  const w = await Workspace.findByIdAndUpdate(req.user.workspace, req.body, { new: true, runValidators: true });
  res.json({ workspace: { id: w.id, name: w.name, domain: w.domain } });
}));

// ---- team ----
router.get('/team', asyncHandler(async (req, res) => {
  const [members, invites] = await Promise.all([
    User.find({ workspace: req.user.workspace }).sort({ createdAt: 1 }),
    Invite.find({ workspace: req.user.workspace }).sort({ createdAt: 1 }),
  ]);
  res.json({
    members: members.map((m) => ({ id: m.id, name: m.name, email: m.email, role: m.role })),
    invites: invites.map((i) => ({ id: i.id, email: i.email, role: i.role })),
  });
}));

// Returns a single-use link (valid 7 days). Email delivery is not configured, so the Admin shares it.
router.post('/team/invites', admin, validate(inviteSchema), asyncHandler(async (req, res) => {
  const { email, role } = req.body;
  if (await User.exists({ email })) throw new AppError(409, 'That person already has an account');
  await Invite.deleteMany({ workspace: req.user.workspace, email });
  const token = crypto.randomBytes(32).toString('hex');
  await Invite.create({ workspace: req.user.workspace, email, role, tokenHash: sha256(token), expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) });
  res.status(201).json({ link: `/register.html?invite=${token}&email=${encodeURIComponent(email)}` });
}));

// ---- API keys ----
router.get('/keys', asyncHandler(async (req, res) => {
  const keys = await ApiKey.find({ workspace: req.user.workspace }).sort({ createdAt: -1 });
  res.json({ items: keys.map((k) => ({ id: k.id, name: k.name, token: `nw_live_••••${k.last4}`, lastUsedAt: k.lastUsedAt })) });
}));

router.post('/keys', admin, validate(keySchema), asyncHandler(async (req, res) => {
  const token = `nw_live_${crypto.randomBytes(24).toString('hex')}`;
  const key = await ApiKey.create({ workspace: req.user.workspace, name: req.body.name, last4: token.slice(-4), hash: sha256(token) });
  // The full token is returned this once and never stored.
  res.status(201).json({ item: { id: key.id, name: key.name, token: `nw_live_••••${key.last4}` }, secret: token });
}));

router.delete('/keys/:id', admin, asyncHandler(async (req, res) => {
  const key = await ApiKey.findOneAndDelete({ _id: objectId(req.params.id, 'Token'), workspace: req.user.workspace });
  if (!key) throw new AppError(404, 'Token not found');
  res.status(204).end();
}));

// ---- cache ----
// No CDN is connected to this project, so this records the request and nothing more.
router.post('/purge-cache', admin, (req, res) => {
  res.json({ ok: true, requestedAt: new Date().toISOString(), connected: false });
});

module.exports = router;
