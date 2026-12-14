'use strict';
const router = require('express').Router();
const { param } = require('express-validator');
const asyncHandler = require('../utils/asyncHandler');
const { requireAuth } = require('../middleware/auth');
const { validateRequest } = require('../middleware/validate');
const notificationController = require('../controllers/notificationController');

router.use(requireAuth);

router.get('/', asyncHandler(notificationController.listNotifications));
router.get('/preferences', asyncHandler(notificationController.getPreferences));
router.patch('/preferences', asyncHandler(notificationController.updatePreferences));
router.patch('/read-all', asyncHandler(notificationController.markAllRead));
router.patch(
  '/:id/read',
  [param('id').isMongoId().withMessage('Invalid notification ID'), validateRequest],
  asyncHandler(notificationController.markRead)
);

module.exports = router;
