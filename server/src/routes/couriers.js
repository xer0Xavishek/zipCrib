'use strict';
const router = require('express').Router();
const { body } = require('express-validator');
const asyncHandler = require('../utils/asyncHandler');
const { validateRequest } = require('../middleware/validate');
const publicController = require('../controllers/publicController');
const courierController = require('../controllers/courierController');

router.get('/', asyncHandler(publicController.listCouriers));

router.post(
  '/estimate',
  [
    body('listingId').isMongoId().withMessage('Valid listingId is required'),
    body('parcelWeightKg').optional().isFloat({ min: 0.1, max: 100 }),
    body('parcelCount').optional().isInt({ min: 1, max: 5000 }),
    validateRequest,
  ],
  asyncHandler(courierController.estimateCourierCosts)
);

module.exports = router;
