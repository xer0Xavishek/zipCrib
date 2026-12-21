'use strict';
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { JWT_SECRET } = require('../config/env');

/**
 * requireAuth — verifies the httpOnly JWT cookie and attaches req.user.
 *
 * Why: checks MongoDB on every authenticated request so suspended or deleted
 * accounts lose access immediately instead of waiting for token expiry.
 */
async function requireAuth(req, res, next) {
  try {
    const token = req.cookies?.token;
    if (!token) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }

    const payload = jwt.verify(token, JWT_SECRET);
    const user = await User.findById(payload.sub).select('+passwordHash +googleCalendarTokens');

    if (!user) {
      return res.status(401).json({ success: false, message: 'User account not found' });
    }

    if (user.isSuspended) {
      return res.status(403).json({
        success: false,
        message: 'Your account has been suspended. Please contact support.',
      });
    }

    req.user = user;
    return next();
  } catch (err) {
    return res.status(401).json({ success: false, message: 'Invalid or expired session' });
  }
}

/**
 * requireRole — restricts a route to one or more allowed roles.
 *
 * Usage: router.get('/admin/users', requireAuth, requireRole('admin'), handler)
 */
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'You do not have permission to perform this action',
      });
    }
    return next();
  };
}

module.exports = { requireAuth, requireRole };
