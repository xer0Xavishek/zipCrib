'use strict';
const router = require('express').Router();
const { body } = require('express-validator');
const asyncHandler = require('../utils/asyncHandler');
const { requireAuth, requireRole } = require('../middleware/auth');
const { validateRequest } = require('../middleware/validate');
const earningsController = require('../controllers/earningsController');

router.use(requireAuth, requireRole('owner'));

router.get('/dashboard', asyncHandler(earningsController.getEarningsDashboard));
router.get('/seasonal-suggestions', asyncHandler(earningsController.getSeasonalSuggestions));
router.post(
  '/payouts',
  [
    body('amount').isFloat({ min: 100 }).withMessage('Minimum payout amount is ৳100'),
    body('method').isIn(['bkash', 'nagad', 'bank']).withMessage('Method must be bkash, nagad, or bank'),
    body('accountNumber').trim().isLength({ min: 5, max: 60 }).withMessage('Valid account number is required'),
    body('accountName').trim().isLength({ min: 2, max: 100 }).withMessage('Account holder name is required'),
    validateRequest,
  ],
  asyncHandler(earningsController.createPayoutRequest)
);

module.exports = router;
