'use strict';
/**
 * server.js — local development entry point.
 *
 * Why: Vercel uses api/index.js (which does NOT call listen()).
 * This file exists only for running the server locally with `npm run dev`.
 * It connects to MongoDB then starts listening on the configured port.
 */
const { PORT } = require('./config/env');
const connectDB = require('./config/db');
const app = require('./app');

connectDB()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Server running → http://localhost:${PORT}`);
      console.log(`Health check  → http://localhost:${PORT}/api/health`);
    });
  })
  .catch((err) => {
    console.error('Failed to connect to MongoDB:', err.message);
    process.exit(1);
  });
