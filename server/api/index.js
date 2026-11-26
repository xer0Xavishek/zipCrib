'use strict';
/**
 * api/index.js — Vercel serverless entry point.
 *
 * Why: Vercel wraps this file as a serverless function.
 * We connect to MongoDB once on cold start and then reuse the cached
 * connection on subsequent warm invocations (see config/db.js).
 * We export the Express app — Vercel calls it like a standard Node HTTP handler.
 *
 * We do NOT call app.listen() here; Vercel manages the HTTP layer.
 */
const connectDB = require('../src/config/db');
const app = require('../src/app');

// Kick off the DB connection.  Errors are logged but do not prevent the
// function from starting — the first request that needs the DB will fail
// with a 500 and the next cold start will retry.
connectDB().catch((err) => {
  console.error('MongoDB connection error:', err.message);
});

module.exports = app;
