'use strict';
const router = require('express').Router();
const { body, param } = require('express-validator');
const asyncHandler = require('../utils/asyncHandler');
const { requireAuth, requireRole } = require('../middleware/auth');
const { validateRequest } = require('../middleware/validate');
const bookingController = require('../controllers/bookingController');

router.use(requireAuth);

router.get('/mine', asyncHandler(bookingController.listMyBookings));

router.post(
  '/',
  requireRole('brand'),
  [
    body('listingId').isMongoId().withMessage('Valid listingId is required'),
    body('startDate').isISO8601().withMessage('Valid startDate is required'),
    body('endDate').isISO8601().withMessage('Valid endDate is required'),
    body('areaRequested')
      .isFloat({ min: 1 })
      .withMessage('Area requested must be at least 1 sq ft'),
    body('goodsType').optional().trim().isLength({ max: 80 }),
    body('notes').optional().trim().isLength({ max: 500 }),
    validateRequest,
  ],
  asyncHandler(bookingController.createBooking)
);

router.get(
  '/:id',
  [param('id').isMongoId().withMessage('Invalid booking ID'), validateRequest],
  asyncHandler(bookingController.getBookingById)
);

router.patch(
  '/:id/approve',
  requireRole('owner'),
  [param('id').isMongoId().withMessage('Invalid booking ID'), validateRequest],
  asyncHandler(bookingController.approveBooking)
);

router.patch(
  '/:id/reject',
  requireRole('owner'),
  [
    param('id').isMongoId().withMessage('Invalid booking ID'),
    body('reason').optional().trim().isLength({ max: 400 }),
    validateRequest,
  ],
  asyncHandler(bookingController.rejectBooking)
);

router.patch(
  '/:id/cancel',
  [
    param('id').isMongoId().withMessage('Invalid booking ID'),
    body('reason').optional().trim().isLength({ max: 400 }),
    validateRequest,
  ],
  asyncHandler(bookingController.cancelBooking)
);

router.patch(
  '/:id/activate',
  [param('id').isMongoId().withMessage('Invalid booking ID'), validateRequest],
  asyncHandler(bookingController.activateBooking)
);

router.patch(
  '/:id/complete',
  requireRole('owner'),
  [param('id').isMongoId().withMessage('Invalid booking ID'), validateRequest],
  asyncHandler(bookingController.completeBooking)
);

module.exports = router;
