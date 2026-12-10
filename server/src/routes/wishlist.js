'use strict';
const router = require('express').Router();
const { param } = require('express-validator');
const asyncHandler = require('../utils/asyncHandler');
const { requireAuth } = require('../middleware/auth');
const { validateRequest } = require('../middleware/validate');
const wishlistController = require('../controllers/wishlistController');

// Compare can be inspected publicly with explicit ?ids=... or when logged in
router.get('/compare', asyncHandler(wishlistController.compareListings));

router.use(requireAuth);

router.get('/', asyncHandler(wishlistController.listWishlist));
router.post(
  '/:listingId',
  [param('listingId').isMongoId().withMessage('Invalid listing ID'), validateRequest],
  asyncHandler(wishlistController.toggleWishlist)
);
router.delete(
  '/:listingId',
  [param('listingId').isMongoId().withMessage('Invalid listing ID'), validateRequest],
  asyncHandler(wishlistController.removeWishlist)
);

module.exports = router;
