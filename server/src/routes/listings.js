'use strict';
const router = require('express').Router();
const { body, param } = require('express-validator');
const asyncHandler = require('../utils/asyncHandler');
const { requireAuth, requireRole } = require('../middleware/auth');
const { validateRequest } = require('../middleware/validate');
const publicController = require('../controllers/publicController');
const listingController = require('../controllers/listingController');
const searchController = require('../controllers/searchController');

const listingValidators = [
  body('title').trim().notEmpty().withMessage('Title is required').isLength({ max: 140 }),
  body('address').trim().notEmpty().withMessage('Address is required'),
  body('area').trim().notEmpty().withMessage('Area / neighborhood is required'),
  body('totalArea').isFloat({ min: 1 }).withMessage('Total area must be at least 1 sq ft'),
  body('availableArea')
    .optional({ values: 'falsy' })
    .isFloat({ min: 0 })
    .withMessage('Available area cannot be negative'),
  body('pricingUnit')
    .isIn(['per_shelf', 'per_sqft', 'per_day', 'per_month'])
    .withMessage('Invalid pricing unit'),
  body('rent').isFloat({ min: 0 }).withMessage('Rent must be 0 or greater'),
  body('deposit').optional({ values: 'falsy' }).isFloat({ min: 0 }),
  body('minDurationDays').optional({ values: 'falsy' }).isInt({ min: 1 }),
  validateRequest,
];

// ── Public static routes (MUST come before /:id) ─────────────────────────────
router.get('/', asyncHandler(publicController.listPublicListings));
router.get('/estimate-earnings', asyncHandler(publicController.estimateEarnings));
router.get('/search', asyncHandler(searchController.searchListings));

// ── Owner routes (MUST come before /:id) ─────────────────────────────────────
router.get('/mine', requireAuth, requireRole('owner'), asyncHandler(listingController.getMyListings));

router.post(
  '/photos',
  requireAuth,
  requireRole('owner'),
  [
    body('imageDataUrl').isString().notEmpty().withMessage('Image payload is required'),
    validateRequest,
  ],
  asyncHandler(listingController.uploadListingPhoto)
);

router.post(
  '/',
  requireAuth,
  requireRole('owner'),
  listingValidators,
  asyncHandler(listingController.createListing)
);

// ── Dynamic :id routes ───────────────────────────────────────────────────────
router.get(
  '/:id',
  [param('id').isMongoId().withMessage('Invalid listing ID'), validateRequest],
  asyncHandler(listingController.getListingById)
);

router.put(
  '/:id',
  requireAuth,
  requireRole('owner'),
  [
    param('id').isMongoId().withMessage('Invalid listing ID'),
    body('title').optional().trim().notEmpty().isLength({ max: 140 }),
    body('totalArea').optional().isFloat({ min: 1 }),
    body('availableArea').optional().isFloat({ min: 0 }),
    body('pricingUnit').optional().isIn(['per_shelf', 'per_sqft', 'per_day', 'per_month']),
    body('rent').optional().isFloat({ min: 0 }),
    body('deposit').optional().isFloat({ min: 0 }),
    validateRequest,
  ],
  asyncHandler(listingController.updateListing)
);

router.patch(
  '/:id/archive',
  requireAuth,
  requireRole('owner'),
  [param('id').isMongoId().withMessage('Invalid listing ID'), validateRequest],
  asyncHandler(listingController.archiveListing)
);

router.delete(
  '/:id',
  requireAuth,
  requireRole('owner'),
  [param('id').isMongoId().withMessage('Invalid listing ID'), validateRequest],
  asyncHandler(listingController.deleteListing)
);

module.exports = router;
