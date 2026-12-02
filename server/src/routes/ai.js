'use strict';
const router = require('express').Router();
const { body } = require('express-validator');
const asyncHandler = require('../utils/asyncHandler');
const { requireAuth, requireRole } = require('../middleware/auth');
const { validateRequest } = require('../middleware/validate');
const aiController = require('../controllers/aiController');

// Feature 2.1 — AI Listing Assistant (Owner only)
router.post(
  '/analyze-listing',
  requireAuth,
  requireRole('owner'),
  [
    body('photos')
      .isArray({ min: 1, max: 8 })
      .withMessage('Upload at least 1 photo before running AI analysis'),
    body('title').optional().isString().isLength({ max: 140 }),
    body('area').optional().isString().isLength({ max: 80 }),
    validateRequest,
  ],
  asyncHandler(aiController.analyzeListing)
);

// Feature 2.2 — AI Space Matchmaker (Public Bangla/Banglish/English query)
router.post(
  '/matchmaker',
  [
    body('query')
      .trim()
      .isLength({ min: 3, max: 400 })
      .withMessage('Describe your storage needs in 3 to 400 characters'),
    body('language').optional().isIn(['en', 'bn', 'both']),
    validateRequest,
  ],
  asyncHandler(aiController.matchmakerSearch)
);

module.exports = router;
