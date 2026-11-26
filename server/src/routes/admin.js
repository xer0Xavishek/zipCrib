'use strict';
const router = require('express').Router();
const { body, param } = require('express-validator');
const asyncHandler = require('../utils/asyncHandler');
const { requireAuth, requireRole } = require('../middleware/auth');
const { validateRequest } = require('../middleware/validate');
const adminController = require('../controllers/adminController');

// Every route here requires an authenticated admin account
router.use(requireAuth, requireRole('admin'));

router.get('/users', asyncHandler(adminController.listUsers));

router.patch(
  '/users/:id/status',
  [
    param('id').isMongoId().withMessage('Invalid user ID'),
    body('isSuspended').isBoolean().withMessage('isSuspended must be a boolean'),
    validateRequest,
  ],
  asyncHandler(adminController.updateUserStatus)
);

router.get('/listings', asyncHandler(adminController.listListings));

router.patch(
  '/listings/:id/status',
  [
    param('id').isMongoId().withMessage('Invalid listing ID'),
    body('status')
      .isIn(['published', 'rejected', 'paused', 'pending'])
      .withMessage('Status must be published, rejected, paused, or pending'),
    body('rejectionReason').optional().trim().isLength({ max: 400 }),
    validateRequest,
  ],
  asyncHandler(adminController.updateListingStatus)
);

module.exports = router;
