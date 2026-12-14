'use strict';
const router = require('express').Router();
const { body, param } = require('express-validator');
const asyncHandler = require('../utils/asyncHandler');
const { requireAuth } = require('../middleware/auth');
const { validateRequest } = require('../middleware/validate');
const agreementController = require('../controllers/agreementController');

router.use(requireAuth);

router.get(
  '/booking/:bookingId',
  [param('bookingId').isMongoId().withMessage('Invalid booking ID'), validateRequest],
  asyncHandler(agreementController.getBookingAgreement)
);

router.post(
  '/booking/:bookingId/generate',
  [
    param('bookingId').isMongoId().withMessage('Invalid booking ID'),
    body('languageMode').optional().isIn(['en', 'bn', 'both']),
    validateRequest,
  ],
  asyncHandler(agreementController.generateAgreement)
);

router.patch(
  '/booking/:bookingId',
  [
    param('bookingId').isMongoId().withMessage('Invalid booking ID'),
    body('titleEn').optional().trim().isLength({ max: 200 }),
    body('titleBn').optional().trim().isLength({ max: 200 }),
    body('contentEn').optional().isString().isLength({ max: 12000 }),
    body('contentBn').optional().isString().isLength({ max: 12000 }),
    body('liabilityClause').optional().isString().isLength({ max: 2000 }),
    body('terminationNoticeDays').optional().isInt({ min: 1, max: 180 }),
    validateRequest,
  ],
  asyncHandler(agreementController.updateAgreementDraft)
);

router.patch(
  '/booking/:bookingId/accept',
  [param('bookingId').isMongoId().withMessage('Invalid booking ID'), validateRequest],
  asyncHandler(agreementController.acceptAgreement)
);

module.exports = router;
