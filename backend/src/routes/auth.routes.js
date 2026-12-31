import { Router } from 'express';
import { register, login, logout, getMe, updateProfile } from '../controllers/auth.controller.js';
import { protect } from '../middlewares/auth.middleware.js';

import { requestPasswordReset, resetPassword } from '../services/passwordReset.js';
import { rateLimit } from '../middlewares/rateLimit.js';

const router = Router();
const limitAuth = rateLimit({ limit: 30, windowMs: 15 * 60_000 });
const limitRecovery = rateLimit({ limit: 12, windowMs: 15 * 60_000 });

// Public routes
router.post('/register', limitAuth, register);
router.post('/login', limitAuth, login);
router.post('/logout', logout);
router.post('/forgot-password', limitRecovery, requestPasswordReset);
router.post('/reset-password', limitRecovery, resetPassword);

// Protected routes
router.get('/me', protect, getMe);
router.put('/profile', protect, updateProfile);

export default router;
