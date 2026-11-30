'use strict';
const router = require('express').Router();
const { body, param } = require('express-validator');
const asyncHandler = require('../utils/asyncHandler');
const { requireAuth } = require('../middleware/auth');
const { validateRequest } = require('../middleware/validate');
const inventoryController = require('../controllers/inventoryController');

// Public QR verification endpoint (scanned from receipt)
router.get(
  '/verify/:qrToken',
  [
    param('qrToken').trim().isLength({ min: 8, max: 64 }).withMessage('Invalid QR token'),
    validateRequest,
  ],
  asyncHandler(inventoryController.verifyQrReceipt)
);

// All remaining inventory & return endpoints require authentication + booking participation
router.use(requireAuth);

router.post(
  '/photos',
  [
    body('imageDataUrl').isString().notEmpty().withMessage('Image payload is required'),
    validateRequest,
  ],
  asyncHandler(inventoryController.uploadInventoryPhoto)
);

router.get(
  '/booking/:bookingId',
  [param('bookingId').isMongoId().withMessage('Invalid booking ID'), validateRequest],
  asyncHandler(inventoryController.getBookingInventory)
);

router.post(
  '/booking/:bookingId/logs',
  [
    param('bookingId').isMongoId().withMessage('Invalid booking ID'),
    body('type').isIn(['check_in', 'check_out']).withMessage('Type must be check_in or check_out'),
    body('items').isArray({ min: 1 }).withMessage('At least one item is required'),
    body('items.*.sku').trim().notEmpty().withMessage('Each item must have an SKU'),
    body('items.*.name').trim().notEmpty().withMessage('Each item must have a name'),
    body('items.*.quantity').isInt({ min: 1 }).withMessage('Quantity must be at least 1'),
    validateRequest,
  ],
  asyncHandler(inventoryController.createInventoryLog)
);

router.patch(
  '/logs/:logId/confirm',
  [
    param('logId').isMongoId().withMessage('Invalid log ID'),
    body('mismatchFlagged').optional().isBoolean(),
    body('mismatchNote').optional().trim().isLength({ max: 400 }),
    validateRequest,
  ],
  asyncHandler(inventoryController.confirmInventoryLog)
);

router.post(
  '/booking/:bookingId/returns',
  [
    param('bookingId').isMongoId().withMessage('Invalid booking ID'),
    body('courier').trim().notEmpty().withMessage('Courier name is required'),
    body('trackingNumber').trim().notEmpty().withMessage('Tracking number is required'),
    validateRequest,
  ],
  asyncHandler(inventoryController.createReturnParcel)
);

router.patch(
  '/returns/:parcelId/status',
  [
    param('parcelId').isMongoId().withMessage('Invalid parcel ID'),
    body('status')
      .isIn(['received', 'condition_checked', 'handed_back'])
      .withMessage('Invalid return status'),
    validateRequest,
  ],
  asyncHandler(inventoryController.updateReturnStatus)
);

module.exports = router;
