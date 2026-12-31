import jwt from 'jsonwebtoken';
import User from '../models/user.model.js';
import { config } from '../config/environment.js';

/**
 * Protect routes by verifying JWT token
 */
export const protect = async (req, res, next) => {
  let token;

  // 1. Extract from Authorization Bearer header first (most reliable for cross-origin SPAs)
  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer ')
  ) {
    token = req.headers.authorization.split(' ')[1];
  }
  // 2. Fallback to httpOnly cookie
  else if (req.cookies && req.cookies.token) {
    token = req.cookies.token;
  }

  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Not authorized to access this route, token missing'
    });
  }

  try {
    const decoded = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
    const user = await User.findById(decoded.id).select('+sessionVersion');

    if (!user || (decoded.version || 0) !== (user.sessionVersion || 0)) {
      return res.status(401).json({
        success: false,
        message: 'The user belonging to this token no longer exists'
      });
    }

    req.user = user;
    req.userId = user._id;
    req.authToken = token;
    next();
  } catch {
    return res.status(401).json({
      success: false,
      message: 'Not authorized, token invalid or expired'
    });
  }
};
