'use strict';
const router = require('express').Router();
const { body } = require('express-validator');
const asyncHandler = require('../utils/asyncHandler');
const { requireAuth } = require('../middleware/auth');
const { validateRequest } = require('../middleware/validate');
const authController = require('../controllers/authController');

// ── Signup & Login ────────────────────────────────────────────────────────────
router.post(
  '/signup',
  [
    body('name').trim().notEmpty().withMessage('Name is required').isLength({ max: 100 }),
    body('email').trim().isEmail().withMessage('Valid email is required'),
    body('password')
      .isLength({ min: 6 })
      .withMessage('Password must be at least 6 characters'),
    body('phone').optional().trim().isLength({ max: 30 }),
    body('role')
      .isIn(['owner', 'brand'])
      .withMessage('Role must be either owner or brand'),
    validateRequest,
  ],
  asyncHandler(authController.signup)
);

router.post(
  '/login',
  [
    body('email').trim().isEmail().withMessage('Valid email is required'),
    body('password').notEmpty().withMessage('Password is required'),
    validateRequest,
  ],
  asyncHandler(authController.login)
);

router.post('/logout', authController.logout);

// ── Current User & Profile ────────────────────────────────────────────────────
router.get('/me', requireAuth, authController.getMe);

router.put(
  '/me',
  requireAuth,
  [
    body('name')
      .optional()
      .trim()
      .notEmpty()
      .withMessage('Name cannot be empty')
      .isLength({ max: 100 }),
    body('phone').optional().trim().isLength({ max: 30 }),
    body('avatarDataUrl').optional().isString(),
    validateRequest,
  ],
  asyncHandler(authController.updateProfile)
);

router.put(
  '/password',
  requireAuth,
  [
    body('currentPassword').optional().isString(),
    body('newPassword')
      .isLength({ min: 6 })
      .withMessage('New password must be at least 6 characters'),
    validateRequest,
  ],
  asyncHandler(authController.changePassword)
);

// ── Google OAuth ──────────────────────────────────────────────────────────────
router.get('/google', authController.googleStart);
router.get('/google/callback', asyncHandler(authController.googleCallback));

module.exports = router;
