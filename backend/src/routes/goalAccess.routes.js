import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { protect } from '../middlewares/auth.middleware.js';
import { rateLimit } from '../middlewares/rateLimit.js';
import GoalAccess from '../models/goalAccess.model.js';
import User from '../models/user.model.js';
import { issueGoalAccess, revokeGoalAccess } from '../services/goalAccess.js';
import { handle, httpError } from './workspace.routes.js';

const router = Router();
const limit = rateLimit({ limit: 10, windowMs: 15 * 60_000, key: (req) => req.userId });
const validPassword = (value, min) => typeof value === 'string' && value.length >= min && Buffer.byteLength(value) <= 72;
router.use(protect);

router.get('/', (req, res) => res.json({ configured: Boolean(req.user.goalsPasswordVersion) }));

router.post('/password', limit, handle(async (req, res) => {
  const { accountPassword, password } = req.body || {};
  if (!validPassword(accountPassword, 1)) throw httpError(400, 'Enter your account password.');
  if (!validPassword(password, 8)) throw httpError(400, 'Use at least 8 characters and at most 72 bytes for your Goals password.');
  if (password === accountPassword) throw httpError(400, 'Choose a Goals password different from your account password.');

  const user = await User.findById(req.userId).select('+password +goalsPasswordHash');
  if (!user || !(await user.comparePassword(accountPassword))) throw httpError(403, 'Incorrect account password.');
  const hash = await bcrypt.hash(password, 12);
  const updated = await User.findOneAndUpdate({
    _id: req.userId, password: user.password, goalsPasswordHash: user.goalsPasswordHash || { $exists: false }
  }, { $set: { goalsPasswordHash: hash }, $inc: { goalsPasswordVersion: 1 } }, { returnDocument: 'after' });
  if (!updated) throw httpError(409, 'Your password changed during this request. Try again.');

  await GoalAccess.deleteMany({ user: req.userId, passwordVersion: { $lt: updated.goalsPasswordVersion } });
  res.json(await issueGoalAccess(req, updated.goalsPasswordVersion));
}));

router.post('/unlock', limit, handle(async (req, res) => {
  const { password } = req.body || {};
  if (!validPassword(password, 1)) throw httpError(400, 'Enter your Goals password.');
  const user = await User.findById(req.userId).select('+goalsPasswordHash');
  if (!user?.goalsPasswordHash) throw httpError(409, 'Set a Goals password first.');
  if (!(await bcrypt.compare(password, user.goalsPasswordHash))) throw httpError(403, 'Incorrect Goals password.');
  res.json(await issueGoalAccess(req, user.goalsPasswordVersion));
}));

router.delete('/', handle(async (req, res) => {
  await revokeGoalAccess(req);
  res.status(204).end();
}));

export default router;
