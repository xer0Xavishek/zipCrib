'use strict';
const router = require('express').Router();
const { body, param } = require('express-validator');
const asyncHandler = require('../utils/asyncHandler');
const { requireAuth, requireRole } = require('../middleware/auth');
const { validateRequest } = require('../middleware/validate');
const invoiceController = require('../controllers/invoiceController');

router.use(requireAuth);

router.get('/mine', asyncHandler(invoiceController.listMyInvoices));

router.get(
  '/verify-session/:sessionId',
  [param('sessionId').trim().notEmpty(), validateRequest],
  asyncHandler(invoiceController.verifyInvoiceSession)
);

router.get(
  '/booking/:bookingId',
  [param('bookingId').isMongoId().withMessage('Invalid booking ID'), validateRequest],
  asyncHandler(invoiceController.listBookingInvoices)
);

router.post(
  '/booking/:bookingId/generate',
  requireRole('owner', 'admin'),
  [
    param('bookingId').isMongoId().withMessage('Invalid booking ID'),
    body('billingMonth').optional().matches(/^\d{4}-\d{2}$/),
    body('graceDays').optional().isInt({ min: 0, max: 30 }),
    body('feePercent').optional().isFloat({ min: 0, max: 50 }),
    body('dueDayOfMonth').optional().isInt({ min: 1, max: 28 }),
    validateRequest,
  ],
  asyncHandler(invoiceController.generateBookingInvoice)
);

router.get(
  '/:id',
  [param('id').isMongoId().withMessage('Invalid invoice ID'), validateRequest],
  asyncHandler(invoiceController.getInvoiceById)
);

router.patch(
  '/:id/late-fee-rule',
  requireRole('owner', 'admin'),
  [
    param('id').isMongoId().withMessage('Invalid invoice ID'),
    body('graceDays').optional().isInt({ min: 0, max: 30 }),
    body('feePercent').optional().isFloat({ min: 0, max: 50 }),
    validateRequest,
  ],
  asyncHandler(invoiceController.updateLateFeeRule)
);

router.post(
  '/:id/checkout',
  requireRole('brand'),
  [param('id').isMongoId().withMessage('Invalid invoice ID'), validateRequest],
  asyncHandler(invoiceController.createInvoiceCheckoutSession)
);

module.exports = router;
