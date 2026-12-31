import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import User from '../models/user.model.js';
import { config } from '../config/environment.js';

const hash = (token) => createHash('sha256').update(token).digest('hex');
const expiredLink = () => Object.assign(new Error('This reset link is invalid or has expired.'), { statusCode: 400 });

async function sendResetEmail(email, link) {
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + config.mailKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: config.mailFrom, to: [email], subject: 'Reset your LIFE OS password',
      text: `Open this link within 30 minutes to reset your password: ${link}\nIf you did not request this, you can ignore this email.`
    }),
    signal: AbortSignal.timeout(8000)
  });
  if (!response.ok) throw new Error('Password reset email delivery failed');
}

export async function requestPasswordReset(req, res, next) {
  try {
    const { email } = req.body;
    if (typeof email !== 'string' || !/^\S+@\S+\.\S+$/.test(email.trim()) || email.length > 254) {
      return res.status(400).json({ success: false, message: 'Enter a valid email address.' });
    }

    const deliver = req.app.locals.sendResetEmail || (config.mailKey && config.mailFrom && sendResetEmail);
    if (!deliver) return res.status(503).json({ success: false, message: 'Password recovery email is currently unavailable.' });

    const token = randomBytes(32).toString('hex');
    const now = new Date();
    const tokenHash = hash(token);
    const user = await User.findOneAndUpdate({
      email: email.trim().toLowerCase(),
      $or: [
        { resetRequestedAt: null },
        { resetRequestedAt: { $lt: new Date(now.getTime() - 60_000) } }
      ]
    }, { resetTokenHash: tokenHash, resetRequestedAt: now, resetExpiresAt: new Date(now.getTime() + 30 * 60_000) });

    if (user) {
      const link = new URL(config.frontendUrl);
      link.hash = new URLSearchParams({ reset: token }).toString();
      try {
        await deliver(user.email, link.href);
      } catch {
        await User.updateOne({ _id: user.id, resetTokenHash: tokenHash }, {
          $unset: { resetTokenHash: 1, resetExpiresAt: 1 }
        });
        console.error('Could not deliver LIFE OS password reset email.');
      }
    }
    return res.json({ success: true, message: 'If an account exists, a reset link will be sent to that address.' });
  } catch (error) {
    next(error);
  }
}

export async function resetPassword(req, res, next) {
  try {
    const { token, newPassword } = req.body;
    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) throw expiredLink();
    if (typeof newPassword !== 'string' || newPassword.length < 8 || Buffer.byteLength(newPassword) > 72) {
      return res.status(400).json({ success: false, message: 'Use at least 8 characters and at most 72 bytes for the password.' });
    }
    const query = { resetTokenHash: hash(token), resetExpiresAt: { $gt: new Date() } };
    if (!(await User.exists(query))) throw expiredLink();
    const password = await bcrypt.hash(newPassword, 10);
    query.resetExpiresAt.$gt = new Date();
    const user = await User.findOneAndUpdate(query, {
      $set: { password },
      $inc: { sessionVersion: 1 },
      $unset: { resetTokenHash: 1, resetExpiresAt: 1, resetRequestedAt: 1 }
    });
    if (!user) throw expiredLink();
    res.clearCookie('token', {
      httpOnly: true,
      secure: config.nodeEnv === 'production',
      sameSite: config.nodeEnv === 'production' ? 'none' : 'lax'
    });
    return res.json({ success: true, message: 'Password updated. Sign in with your new password.' });
  } catch (error) {
    next(error);
  }
}
