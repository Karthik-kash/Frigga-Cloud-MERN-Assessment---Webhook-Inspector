const crypto = require('crypto');
const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { z } = require('zod');
const env = require('../config/env');
const User = require('../models/User');
const Workspace = require('../models/Workspace');
const Invite = require('../models/Invite');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const auth = require('../middleware/auth');
const { authLimiter } = require('../middleware/limiters');
const { seedWorkspaceDefaults } = require('../services/workspaceSetup');

const email = z.string().trim().toLowerCase().email('Enter a valid email address').max(254);

const registerSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(80),
  org: z.string().trim().max(80).optional(),
  email,
  // bcrypt only uses the first 72 bytes.
  password: z.string().min(10, 'Password must be at least 10 characters').max(72, 'Password is too long'),
  invite: z.string().max(200).optional(),
});
const loginSchema = z.object({ email, password: z.string().min(1, 'Password is required').max(72), remember: z.boolean().optional() });

// Compared against when the email is unknown, so response time does not reveal which emails exist.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 12);

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
const initials = (name) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
const sign = (user, remember) => jwt.sign({ sub: user.id }, env.jwtSecret, { algorithm: 'HS256', expiresIn: remember ? '14d' : '12h' });

const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, title: u.title, initials: initials(u.name) });

router.post('/register', authLimiter, validate(registerSchema), asyncHandler(async (req, res) => {
  const { name, org, password, invite } = req.body;
  const passwordHash = await bcrypt.hash(password, 12);
  let workspace;
  let role = 'Admin';
  let title = 'Workspace owner';

  if (invite) {
    const inv = await Invite.findOne({ tokenHash: sha256(invite), expiresAt: { $gt: new Date() } });
    if (!inv || inv.email !== req.body.email) throw new AppError(400, 'This invitation is invalid, expired, or for a different email');
    workspace = await Workspace.findById(inv.workspace);
    role = inv.role;
    title = role;
    await inv.deleteOne();
  } else {
    if (!org) throw new AppError(400, 'Workspace name is required');
    workspace = await Workspace.create({ name: org });
    await seedWorkspaceDefaults(workspace._id);
  }

  let user;
  try {
    user = await User.create({ workspace: workspace._id, name, email: req.body.email, passwordHash, role, title });
  } catch (err) {
    if (err.code === 11000) throw new AppError(409, 'An account with this email already exists');
    throw err;
  }
  res.status(201).json({ token: sign(user, true), user: publicUser(user) });
}));

router.post('/login', authLimiter, validate(loginSchema), asyncHandler(async (req, res) => {
  const user = await User.findOne({ email: req.body.email }).select('+passwordHash');
  const ok = await bcrypt.compare(req.body.password, user ? user.passwordHash : DUMMY_HASH);
  if (!user || !ok) throw new AppError(401, 'Invalid email or password');
  res.json({ token: sign(user, req.body.remember), user: publicUser(user) });
}));

router.get('/me', auth, asyncHandler(async (req, res) => {
  const workspace = await Workspace.findById(req.user.workspace);
  res.json({ user: publicUser(req.user), workspace: { id: workspace.id, name: workspace.name, domain: workspace.domain } });
}));

// Always answers the same way so it cannot be used to discover accounts.
// No email provider is configured in this project, so nothing is sent.
router.post('/forgot', authLimiter, validate(z.object({ email })), (req, res) => {
  res.json({ ok: true, message: 'If an account exists for that email, a recovery link has been sent.' });
});

module.exports = router;
