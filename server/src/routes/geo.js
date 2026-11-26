'use strict';
const router = require('express').Router();
const { query } = require('express-validator');
const asyncHandler = require('../utils/asyncHandler');
const { validateRequest } = require('../middleware/validate');
const { geocode, reverseGeocode } = require('../services/geo');

/**
 * GET /api/geo/search?q=...
 * Server-proxied Bangladesh place search (called on submit, never per keystroke).
 */
router.get(
  '/search',
  [
    query('q')
      .trim()
      .isLength({ min: 2, max: 160 })
      .withMessage('Search query must be between 2 and 160 characters'),
    validateRequest,
  ],
  asyncHandler(async (req, res) => {
    const items = await geocode(req.query.q);
    res.json({ success: true, data: { items } });
  })
);

/**
 * GET /api/geo/reverse?lat=...&lng=...
 * Server-proxied reverse geocoding for draggable map pins.
 */
router.get(
  '/reverse',
  [
    query('lat')
      .isFloat({ min: -90, max: 90 })
      .withMessage('Valid latitude (-90 to 90) is required'),
    query('lng')
      .isFloat({ min: -180, max: 180 })
      .withMessage('Valid longitude (-180 to 180) is required'),
    validateRequest,
  ],
  asyncHandler(async (req, res) => {
    const result = await reverseGeocode(req.query.lat, req.query.lng);
    res.json({ success: true, data: result });
  })
);

module.exports = router;
