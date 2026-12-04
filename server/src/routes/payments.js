'use strict';
const router = require('express').Router();
const { body, param } = require('express-validator');
const asyncHandler = require('../utils/asyncHandler');
const { requireAuth, requireRole } = require('../middleware/auth');
const { validateRequest } = require('../middleware/validate');
const paymentController = require('../controllers/paymentController');

router.use(requireAuth);

router.post(
  '/checkout',
  requireRole('brand'),
  [body('bookingId').isMongoId().withMessage('Valid bookingId is required'), validateRequest],
  asyncHandler(paymentController.createCheckoutSession)
);

router.get(
  '/verify-session/:sessionId',
  [param('sessionId').trim().notEmpty().withMessage('sessionId is required'), validateRequest],
  asyncHandler(paymentController.verifyCheckoutSession)
);

router.get(
  '/booking/:bookingId',
  [param('bookingId').isMongoId().withMessage('Invalid booking ID'), validateRequest],
  asyncHandler(paymentController.getBookingPayment)
);

router.post(
  '/booking/:bookingId/settle-deposit',
  requireRole('owner', 'admin'),
  [
    param('bookingId').isMongoId().withMessage('Invalid booking ID'),
    body('deductionAmount')
      .isFloat({ min: 0 })
      .withMessage('Deduction amount must be 0 or greater'),
    body('inspectionNote').optional().trim().isLength({ max: 600 }),
    validateRequest,
  ],
  asyncHandler(paymentController.settleDeposit)
);

module.exports = router;
