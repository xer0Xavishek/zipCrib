'use strict';
const router = require('express').Router();
const { body, param } = require('express-validator');
const asyncHandler = require('../utils/asyncHandler');
const { requireAuth } = require('../middleware/auth');
const { validateRequest } = require('../middleware/validate');
const reviewController = require('../controllers/reviewController');

// Public approved reviews & Trust Score breakdown for a listing
router.get(
  '/listing/:listingId',
  [param('listingId').isMongoId().withMessage('Invalid listing ID'), validateRequest],
  asyncHandler(reviewController.getListingReviews)
);

router.get(
  '/user/:userId',
  [param('userId').isMongoId().withMessage('Invalid user ID'), validateRequest],
  asyncHandler(reviewController.getUserReviews)
);

router.use(requireAuth);

router.post(
  '/',
  [
    body('bookingId').isMongoId().withMessage('Valid bookingId is required'),
    body('overallRating')
      .isFloat({ min: 1, max: 5 })
      .withMessage('Overall rating must be between 1 and 5'),
    body('categories.cleanliness').isFloat({ min: 1, max: 5 }),
    body('categories.security').isFloat({ min: 1, max: 5 }),
    body('categories.communication').isFloat({ min: 1, max: 5 }),
    body('categories.punctuality').isFloat({ min: 1, max: 5 }),
    body('comment')
      .trim()
      .isLength({ min: 5, max: 1500 })
      .withMessage('Review comment must be between 5 and 1500 characters'),
    validateRequest,
  ],
  asyncHandler(reviewController.createReview)
);

router.get(
  '/booking/:bookingId',
  [param('bookingId').isMongoId().withMessage('Invalid booking ID'), validateRequest],
  asyncHandler(reviewController.getBookingReviews)
);

module.exports = router;
