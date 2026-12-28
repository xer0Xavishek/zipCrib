'use strict';
/**
 * app.js — Express application factory.
 *
 * Why: exporting the app (not calling listen() here) lets us reuse the same
 * object in both the local dev server (src/server.js) and the Vercel
 * serverless entry (api/index.js).
 */

// Load and validate env vars before anything else.
// This will throw at startup if a required variable is missing.
const { CLIENT_URL, NODE_ENV } = require('./config/env');

const fs           = require('fs');
const path         = require('path');
const express      = require('express');
const cors         = require('cors');
const cookieParser = require('cookie-parser');
const helmet       = require('helmet');

const { requestLogger } = require('./middleware/requestLogger');
const { errorHandler }  = require('./middleware/errorHandler');
const asyncHandler      = require('./utils/asyncHandler');
const paymentController = require('./controllers/paymentController');
const healthRouter      = require('./routes/health');

const app = express();

// Trust Render / reverse-proxy TLS headers so secure cookies & req.protocol work
app.set('trust proxy', 1);

// ── Security headers ──────────────────────────────────────────────────────────
// Disable strict default CSP so served SPA can load Cloudinary, OSM tiles,
// Google Fonts, and Stripe Checkout assets without being blocked.
app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false,
}));

// ── CORS ──────────────────────────────────────────────────────────────────────
// Why: credentials:true is required so the browser sends the httpOnly JWT
// cookie.  origin must be explicit (not '*') when credentials are enabled.
app.use(cors({
  origin:      CLIENT_URL,
  credentials: true,
}));

// ── Stripe webhook (MUST precede express.json so Stripe signature sees raw body) ──
app.post(
  '/api/payments/webhook',
  express.raw({ type: 'application/json' }),
  asyncHandler(paymentController.handleStripeWebhook)
);

// ── Body parsing ──────────────────────────────────────────────────────────────
app.use(cookieParser());
// Allow larger JSON payloads so image uploads sent as data URLs succeed.
app.use(express.json({ limit: '12mb' }));

// ── Request logger ────────────────────────────────────────────────────────────
app.use(requestLogger);

// ── Routes ────────────────────────────────────────────────────────────────────
app.use('/api/health',          healthRouter);
app.use('/api/auth',            require('./routes/auth'));
app.use('/api/admin',           require('./routes/admin'));
app.use('/api/listings',        require('./routes/listings'));
app.use('/api/bookings',        require('./routes/bookings'));
app.use('/api/inventory',       require('./routes/inventory'));
app.use('/api/ai',              require('./routes/ai'));
app.use('/api/payments',        require('./routes/payments'));
app.use('/api/reviews',         require('./routes/reviews'));
app.use('/api/seasonal-events', require('./routes/seasonalEvents'));
app.use('/api/couriers',        require('./routes/couriers'));
app.use('/api/geo',             require('./routes/geo'));
app.use('/api/calendar',        require('./routes/calendar'));
app.use('/api/earnings',        require('./routes/earnings'));
app.use('/api/wishlist',        require('./routes/wishlist'));
app.use('/api/saved-searches',  require('./routes/savedSearches'));
app.use('/api/agreements',      require('./routes/agreements'));
app.use('/api/invoices',        require('./routes/invoices'));
app.use('/api/notifications',   require('./routes/notifications'));
app.use('/api/disputes',        require('./routes/disputes'));
app.use('/api/cron',            require('./routes/cron'));

// ── 404 for unknown /api paths ────────────────────────────────────────────────
app.use('/api', (req, res) => {
  res.status(404).json({ success: false, message: 'Route not found' });
});

// ── Serve built React client on single-service hosts (e.g. Render.com) ────────
const clientDistPath = path.resolve(__dirname, '../../client/dist');
const clientIndexPath = path.join(clientDistPath, 'index.html');
if (NODE_ENV === 'production' && fs.existsSync(clientIndexPath)) {
  app.use(express.static(clientDistPath, { maxAge: '1d' }));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    return res.sendFile(clientIndexPath);
  });
}

// ── Central error handler (must be last middleware) ───────────────────────────
app.use(errorHandler);

module.exports = app;
