'use strict';
const mongoose = require('mongoose');
const { MONGODB_URI } = require('./env');

/**
 * Cached Mongoose connection.
 *
 * Why: Vercel serverless functions may reuse the same Node.js process across
 * invocations (warm start).  Storing the connection on `global` lets us skip
 * the expensive connect() on every request and avoid "too many connections"
 * errors on MongoDB Atlas free-tier.
 *
 * On a traditional long-running server this behaves like a normal singleton.
 */

// Use the global object as a cache bucket (persists across hot reloads in dev).
let cached = global._mongooseCache;
if (!cached) {
  cached = global._mongooseCache = { conn: null, promise: null };
}

async function connectDB() {
  // Return the existing open connection immediately.
  if (cached.conn) return cached.conn;

  // If a connection attempt is already in progress, wait for it.
  if (!cached.promise) {
    cached.promise = mongoose.connect(MONGODB_URI, {
      // Why: disable Mongoose's internal command buffering so we get an error
      // immediately if we call a model before the DB is ready.
      bufferCommands: false,
    });
  }

  try {
    cached.conn = await cached.promise;
    console.log('MongoDB connected');
    return cached.conn;
  } catch (err) {
    // Clear the promise so the next call retries the connection.
    cached.promise = null;
    throw err;
  }
}

module.exports = connectDB;
