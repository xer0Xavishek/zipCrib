'use strict';
/**
 * asyncHandler — wraps an async route handler so errors reach the central
 * error middleware without try/catch boilerplate in every controller.
 *
 * Why: Express does not catch Promise rejections automatically (before v5).
 * Without this wrapper an unhandled rejection silently hangs the request.
 *
 * Usage:
 *   router.get('/listings', asyncHandler(async (req, res) => {
 *     const listings = await Listing.find();
 *     res.json({ success: true, data: listings });
 *   }));
 */
function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

module.exports = asyncHandler;
