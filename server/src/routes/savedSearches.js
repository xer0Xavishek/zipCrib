'use strict';
const router = require('express').Router();
const { body, param } = require('express-validator');
const asyncHandler = require('../utils/asyncHandler');
const { requireAuth } = require('../middleware/auth');
const { validateRequest } = require('../middleware/validate');
const savedSearchController = require('../controllers/savedSearchController');

router.use(requireAuth);

router.get('/', asyncHandler(savedSearchController.listSavedSearches));
router.post(
  '/',
  [
    body('name').trim().isLength({ min: 2, max: 100 }).withMessage('Name must be 2 to 100 characters'),
    validateRequest,
  ],
  asyncHandler(savedSearchController.createSavedSearch)
);
router.patch(
  '/:id',
  [param('id').isMongoId().withMessage('Invalid saved search ID'), validateRequest],
  asyncHandler(savedSearchController.updateSavedSearch)
);
router.delete(
  '/:id',
  [param('id').isMongoId().withMessage('Invalid saved search ID'), validateRequest],
  asyncHandler(savedSearchController.deleteSavedSearch)
);

module.exports = router;
