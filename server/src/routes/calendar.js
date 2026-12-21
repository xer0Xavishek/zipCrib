'use strict';
const router = require('express').Router();
const { body, param } = require('express-validator');
const asyncHandler = require('../utils/asyncHandler');
const { requireAuth, requireRole } = require('../middleware/auth');
const { validateRequest } = require('../middleware/validate');
const calendarController = require('../controllers/calendarController');

// Public listing handover slots & Google OAuth callback
router.get(
  '/slots/listing/:listingId',
  [param('listingId').isMongoId().withMessage('Invalid listing ID'), validateRequest],
  asyncHandler(calendarController.listListingSlots)
);
router.get('/callback', asyncHandler(calendarController.googleCalendarCallback));

router.use(requireAuth);

router.get('/status', asyncHandler(calendarController.getCalendarStatus));
router.get('/connect', calendarController.connectGoogleCalendar);
router.post('/disconnect', asyncHandler(calendarController.disconnectGoogleCalendar));
router.get('/upcoming', asyncHandler(calendarController.listUpcomingHandovers));

router.get('/slots/mine', requireRole('owner'), asyncHandler(calendarController.listMySlots));
router.post(
  '/slots',
  requireRole('owner'),
  [
    body('listingId').isMongoId().withMessage('Valid listingId is required'),
    body('dayOfWeek').isInt({ min: 0, max: 6 }).withMessage('dayOfWeek must be 0–6'),
    body('startTime').matches(/^\d{2}:\d{2}$/).withMessage('startTime must be HH:mm'),
    body('endTime').matches(/^\d{2}:\d{2}$/).withMessage('endTime must be HH:mm'),
    body('slotType').optional().isIn(['drop_off', 'pickup', 'both']),
    validateRequest,
  ],
  asyncHandler(calendarController.createSlot)
);
router.patch(
  '/slots/:id',
  requireRole('owner'),
  [param('id').isMongoId().withMessage('Invalid slot ID'), validateRequest],
  asyncHandler(calendarController.updateSlot)
);
router.delete(
  '/slots/:id',
  requireRole('owner'),
  [param('id').isMongoId().withMessage('Invalid slot ID'), validateRequest],
  asyncHandler(calendarController.deleteSlot)
);

router.patch(
  '/bookings/:bookingId/reschedule',
  [
    param('bookingId').isMongoId().withMessage('Invalid booking ID'),
    body('handoverStartTime').optional().matches(/^\d{2}:\d{2}$/),
    body('handoverEndTime').optional().matches(/^\d{2}:\d{2}$/),
    body('pickupStartTime').optional().matches(/^\d{2}:\d{2}$/),
    body('pickupEndTime').optional().matches(/^\d{2}:\d{2}$/),
    validateRequest,
  ],
  asyncHandler(calendarController.rescheduleBookingHandover)
);

router.post(
  '/bookings/:bookingId/sync',
  [param('bookingId').isMongoId().withMessage('Invalid booking ID'), validateRequest],
  asyncHandler(calendarController.syncBookingCalendarNow)
);

module.exports = router;
