'use strict';
const router = require('express').Router();

/**
 * GET /api/health
 *
 * Why: a cheap endpoint that lets us verify the server is running and
 * reachable without touching the database.  Vercel and monitoring tools
 * can hit this to confirm a cold-start succeeded.
 */
router.get('/', (req, res) => {
  res.json({
    success: true,
    data: {
      status:    'ok',
      timestamp: new Date().toISOString(),
      env:       process.env.NODE_ENV || 'development',
    },
  });
});

module.exports = router;
