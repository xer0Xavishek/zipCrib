'use strict';
const router = require('express').Router();
const { body, param } = require('express-validator');
const asyncHandler = require('../utils/asyncHandler');
const { requireAuth } = require('../middleware/auth');
const { validateRequest } = require('../middleware/validate');
const disputeController = require('../controllers/disputeController');

router.use(requireAuth);

router.get(
  '/booking/:bookingId/messages',
  [param('bookingId').isMongoId().withMessage('Invalid booking ID'), validateRequest],
  asyncHandler(disputeController.listBookingMessages)
);

router.post(
  '/booking/:bookingId/messages',
  [
    param('bookingId').isMongoId().withMessage('Invalid booking ID'),
    body('text').optional().isString().isLength({ max: 2000 }),
    validateRequest,
  ],
  asyncHandler(disputeController.postBookingMessage)
);

router.get(
  '/booking/:bookingId/incidents',
  [param('bookingId').isMongoId().withMessage('Invalid booking ID'), validateRequest],
  asyncHandler(disputeController.listBookingIncidents)
);

router.post(
  '/booking/:bookingId/incidents',
  [
    param('bookingId').isMongoId().withMessage('Invalid booking ID'),
    body('title').trim().isLength({ min: 4, max: 140 }).withMessage('Title must be 4-140 characters'),
    body('description')
      .trim()
      .isLength({ min: 10, max: 2500 })
      .withMessage('Description must be 10-2500 characters'),
    body('category')
      .optional()
      .isIn(['damage', 'missing_inventory', 'access_denied', 'payment_dispute', 'other']),
    body('preferredLanguage').optional().isIn(['en', 'bn']),
    validateRequest,
  ],
  asyncHandler(disputeController.createIncident)
);

module.exports = router;
