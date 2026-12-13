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

router.get('/reviews', asyncHandler(adminController.listReviews));

router.patch(
  '/reviews/:id/moderate',
  [
    param('id').isMongoId().withMessage('Invalid review ID'),
    body('action').isIn(['approve', 'reject']).withMessage('action must be approve or reject'),
    body('note').optional().trim().isLength({ max: 500 }),
    validateRequest,
  ],
  asyncHandler(adminController.moderateReview)
);

router.get('/couriers', asyncHandler(adminController.listAdminCouriers));

router.post(
  '/couriers',
  [
    body('name').trim().isLength({ min: 2, max: 60 }).withMessage('Courier name is required'),
    body('baseFee').isFloat({ min: 0 }).withMessage('baseFee must be non-negative'),
    body('perKgRate').isFloat({ min: 0 }).withMessage('perKgRate must be non-negative'),
    body('perZoneRate').optional().isFloat({ min: 0 }),
    validateRequest,
  ],
  asyncHandler(adminController.createCourier)
);

router.patch(
  '/couriers/:id',
  [
    param('id').isMongoId().withMessage('Invalid courier ID'),
    body('baseFee').optional().isFloat({ min: 0 }),
    body('perKgRate').optional().isFloat({ min: 0 }),
    body('perZoneRate').optional().isFloat({ min: 0 }),
    validateRequest,
  ],
  asyncHandler(adminController.updateCourier)
);

router.delete(
  '/couriers/:id',
  [param('id').isMongoId().withMessage('Invalid courier ID'), validateRequest],
  asyncHandler(adminController.deleteCourier)
);

router.get('/disputes', asyncHandler(adminController.listDisputes));

router.patch(
  '/disputes/:id/resolve',
  [
    param('id').isMongoId().withMessage('Invalid dispute ID'),
    body('status').isIn(['under_review', 'resolved', 'dismissed']),
    body('resolutionNote').optional().trim().isLength({ max: 1000 }),
    validateRequest,
  ],
  asyncHandler(adminController.resolveDispute)
);

module.exports = router;
