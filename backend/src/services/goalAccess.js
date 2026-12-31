import { createHash, randomBytes } from 'node:crypto';
import GoalAccess from '../models/goalAccess.model.js';

const accessLifetimeMs = 5 * 60_000;
const digest = (value) => createHash('sha256').update(value).digest('hex');

function grantFilter(req) {
  const token = req.get('X-Goals-Access');
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  return { _id: digest(token), user: req.userId, authSession: digest(req.authToken) };
}

export async function findGoalAccess(req) {
  const filter = grantFilter(req);
  if (!filter || !req.user.goalsPasswordVersion) return null;
  return GoalAccess.exists({
    ...filter,
    passwordVersion: req.user.goalsPasswordVersion,
    expiresAt: { $gt: new Date() }
  });
}

export async function assertGoalAccess(req) {
  if (!(await findGoalAccess(req))) {
    throw Object.assign(new Error('Unlock Goals with your Goals password to continue.'), { statusCode: 423 });
  }
}

export async function issueGoalAccess(req, passwordVersion) {
  const token = randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + accessLifetimeMs);
  await GoalAccess.create({
    _id: digest(token), user: req.userId, authSession: digest(req.authToken),
    passwordVersion, expiresAt
  });
  return { token, expiresAt };
}

export async function revokeGoalAccess(req) {
  const filter = grantFilter(req);
  if (filter) await GoalAccess.deleteOne(filter);
}
